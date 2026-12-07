import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import type { PushGateway, PushMessage, PushResult } from '../../src/adapters/fcm';
import type { Background } from '../../src/lib/background';
import { createPushEvents } from '../../src/modules/push/events';
import { adminForTests, appForTests, bearer, signUp, testClock, uniq } from './helpers';

// NOT-001/002/003 and BR-014 against the emulators: device-token ownership through the API,
// recipients derived from current memberships / record owner, payloads without private data,
// one push per logical event, and removal of tokens FCM rejects. The push gateway is a
// test-only recorder (FCM itself cannot run on the emulators); it is not delivery evidence.

const T0 = new Date('2030-07-01T01:00:00.000Z'); // 08:00 WIB
const MIN = 60_000;
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);
const LAT = -7.0489;
const LNG = 110.4381;
const M_PER_DEG_LAT = (Math.PI / 180) * 6_371_008.8;

type Sent = PushMessage & { tokens: string[] };
const recorder = {
  sends: [] as Sent[],
  invalid: new Set<string>(),
};
const push: PushGateway = {
  async send(input): Promise<PushResult> {
    recorder.sends.push(input);
    const invalidTokens = input.tokens.filter((t) => recorder.invalid.has(t));
    return { sent: input.tokens.length - invalidTokens.length, failed: invalidTokens.length, invalidTokens };
  },
};

const clock = testClock(at(-24 * 60 * MIN));
const background: Background = () => {}; // leave AI is not part of this suite
const app = appForTests({ clock, push: () => push, background });
const { db } = adminForTests();
const events = createPushEvents({ db: () => db, push: () => push });

type User = Awaited<ReturnType<typeof signUp>>;
const tokenOf = (u: User, n = 1) => `tok_${u.uid}_${n}_abcdefghijklmnop`;

const put = (token: string, body: unknown) => request(app).put('/api/v1/devices/token').set(bearer(token)).send(body as object);
const del = (token: string, body: unknown) => request(app).delete('/api/v1/devices/token').set(bearer(token)).send(body as object);
const post = (path: string, token: string, body: unknown = {}) => request(app).post(`/api/v1${path}`).set(bearer(token)).send(body as object);
const patch = (path: string, token: string, body: unknown) => request(app).patch(`/api/v1${path}`).set(bearer(token)).send(body as object);

// Push is fire-and-forget after commit: wait for the expected count, then give stray sends a
// moment to show up before asserting nothing more arrived.
async function sendsSettle(count: number) {
  await expect.poll(() => recorder.sends.length, { timeout: 5000 }).toBe(count);
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(recorder.sends.length).toBe(count);
}

type World = { courseId: string; labId: string; asprak: User; ani: User; budi: User; cici: User; dodi: User; outsider: User };

// ani, budi: active in the lab. cici: inactive (transferred out). dodi: another lab.
async function world(): Promise<World> {
  const [asprak, ani, budi, cici, dodi, outsider] = await Promise.all([signUp(), signUp(), signUp(), signUp(), signUp(), signUp()]);
  const courseId = uniq('C');
  const labId = uniq('LAB');
  const otherLab = uniq('LAB');
  await db.doc(`courses/${courseId}`).set({ code: courseId, name: 'Jaringan Komputer', archived: false });
  for (const id of [labId, otherLab]) {
    await db.doc(`labs/${id}`).set({
      courseId, code: id, name: 'Lab B2', locationLabel: 'Gedung B', latitude: LAT, longitude: LNG,
      radiusM: 50, gracePeriodMin: 10, fineAmountIdr: 5000, archived: false,
    });
  }
  await db.doc(`assistant_assignments/${labId}_${asprak.uid}`).set({ courseId, labId, uid: asprak.uid, active: true, name: 'Citra', nim: 'A003' });
  const members: [User, string, boolean][] = [[ani, labId, true], [budi, labId, true], [cici, labId, false], [dodi, otherLab, true]];
  for (const [u, lab, active] of members) {
    await db.doc(`student_memberships/${courseId}_${u.uid}`).set({ courseId, labId: lab, uid: u.uid, active, name: 'X', nim: u.uid.slice(0, 6) });
  }
  for (const u of [asprak, ani, budi, cici, dodi, outsider]) {
    const res = await put(u.idToken, { token: tokenOf(u), platform: 'android' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  }
  return { courseId, labId, asprak, ani, budi, cici, dodi, outsider };
}

async function createSession(w: World, startOffset: number, endOffset: number) {
  clock.set(at(-24 * 60 * MIN));
  const res = await post('/sessions', w.asprak.idToken, {
    labId: w.labId, title: 'Praktikum Jaringan', classLabel: 'IF-47-01', startAt: at(startOffset).toISOString(), endAt: at(endOffset).toISOString(),
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.data.id as string;
}

const tokenDoc = async (token: string) => (await db.doc(`device_tokens/${token}`).get()).data();

// Nothing private may travel in a push: no reason, amount, order or payment data.
function expectNoPrivateData(sent: Sent, extra: string[] = []) {
  const text = JSON.stringify({ title: sent.title, body: sent.body, data: sent.data });
  for (const forbidden of ['Rp', '5000', '5.000', ...extra]) expect(text).not.toContain(forbidden);
  expect(text).not.toMatch(/PL[A-Z0-9]{8,}/); // merchant order IDs
  for (const key of Object.keys(sent.data)) expect(['kind', 'sessionId']).toContain(key);
}

beforeEach(() => {
  recorder.sends = [];
  recorder.invalid.clear();
});

describe('PUT/DELETE /devices/token (NOT-003)', () => {
  it('registers the caller as owner; the token is never echoed back', async () => {
    const u = await signUp();
    const res = await put(u.idToken, { token: tokenOf(u), platform: 'android' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain(tokenOf(u));
    expect(await tokenDoc(tokenOf(u))).toMatchObject({ uid: u.uid, platform: 'android' });
  });

  it('rejects a missing ID token, unknown fields, a claimed uid and malformed tokens', async () => {
    const u = await signUp();
    expect((await request(app).put('/api/v1/devices/token').send({ token: tokenOf(u), platform: 'android' })).status).toBe(401);
    const withUid = await put(u.idToken, { token: tokenOf(u), platform: 'android', uid: 'someone-else' });
    expect(withUid.status).toBe(400);
    expect(withUid.body.error.fieldErrors).toHaveProperty('uid');
    for (const token of ['short', 'has/slash/in/it/xxxxxxxxxxxx', '__reserved_firestore_id__', 'x'.repeat(1025)]) {
      expect((await put(u.idToken, { token, platform: 'android' })).status).toBe(400);
    }
    expect((await put(u.idToken, { token: tokenOf(u), platform: 'ios' })).status).toBe(400);
  });

  it('account switch on the same phone: the token moves to the account that signed in last', async () => {
    const [first, second] = await Promise.all([signUp(), signUp()]);
    const shared = tokenOf(first, 9);
    await put(first.idToken, { token: shared, platform: 'android' });
    await put(second.idToken, { token: shared, platform: 'android' });
    expect(await tokenDoc(shared)).toMatchObject({ uid: second.uid });
  });

  it('DELETE removes only a token the caller owns; the answer does not reveal ownership', async () => {
    const [owner, other] = await Promise.all([signUp(), signUp()]);
    const token = tokenOf(owner);
    await put(owner.idToken, { token, platform: 'android' });
    const foreign = await del(other.idToken, { token });
    expect(foreign.status).toBe(200);
    expect(await tokenDoc(token)).toMatchObject({ uid: owner.uid });
    const mine = await del(owner.idToken, { token });
    expect(mine.body).toEqual(foreign.body);
    expect(await tokenDoc(token)).toBeUndefined();
    expect((await del(owner.idToken, { token })).status).toBe(200); // idempotent
  });
});

describe('session pushes go to the lab\'s current Praktikan only (NOT-001, BR-014)', () => {
  it('first opening notifies active members once; reopen does not resend', async () => {
    const w = await world();
    const id = await createSession(w, 0, 120 * MIN);
    clock.set(at(-5 * MIN));
    expect((await post(`/sessions/${id}/open`, w.asprak.idToken)).status).toBe(200);
    await sendsSettle(1);
    const [sent] = recorder.sends;
    expect(sent?.tokens.sort()).toEqual([tokenOf(w.ani), tokenOf(w.budi)].sort());
    expect(sent).toMatchObject({ title: 'Praktikum dibuka', data: { kind: 'session', sessionId: id } });
    expect(sent?.body).toContain('Praktikum Jaringan · IF-47-01');
    expectNoPrivateData(sent!);

    // Opening again while open, then close and reopen: no second opening push (SES-002-AC04).
    await post(`/sessions/${id}/open`, w.asprak.idToken);
    await post(`/sessions/${id}/close`, w.asprak.idToken);
    clock.set(at(30 * MIN));
    expect((await post(`/sessions/${id}/reopen`, w.asprak.idToken, { reason: 'Ditutup terlalu cepat' })).status).toBe(200);
    await sendsSettle(1);
  });

  it('a schedule change notifies the same recipients with the new WIB time', async () => {
    const w = await world();
    const id = await createSession(w, 180 * MIN, 300 * MIN);
    const res = await patch(`/sessions/${id}`, w.asprak.idToken, { startAt: at(240 * MIN).toISOString() });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    await sendsSettle(1);
    const [sent] = recorder.sends;
    expect(sent?.tokens.sort()).toEqual([tokenOf(w.ani), tokenOf(w.budi)].sort());
    // 2030-07-01T05:00Z = Senin, 1 Jul 2030 12.00 WIB
    expect(sent).toMatchObject({ title: 'Jadwal praktikum berubah', body: 'Praktikum Jaringan · IF-47-01: Sen, 1 Jul 2030 12.00 WIB' });
    expectNoPrivateData(sent!);
  });
});

describe('owner pushes (NOT-001/002)', () => {
  it('leave decision goes to the requester only and never carries the reason', async () => {
    const w = await world();
    const id = await createSession(w, 0, 120 * MIN);
    clock.set(at(-60 * MIN));
    expect((await post(`/sessions/${id}/leave`, w.ani.idToken, { reason: 'Demam tinggi sejak semalam' })).status).toBe(201);
    expect((await post(`/leave/${id}_${w.ani.uid}/decision`, w.asprak.idToken, { decision: 'approved' })).status).toBe(200);
    await sendsSettle(1);
    const [sent] = recorder.sends;
    expect(sent).toMatchObject({ tokens: [tokenOf(w.ani)], title: 'Izin disetujui', data: { kind: 'leave' } });
    expectNoPrivateData(sent!, ['Demam', 'semalam']);
    // A repeated decision is refused and sends nothing.
    await post(`/leave/${id}_${w.ani.uid}/decision`, w.asprak.idToken, { decision: 'rejected' });
    await sendsSettle(1);
  });

  it('a late check-in notifies the fine owner once, without the amount', async () => {
    const w = await world();
    const id = await createSession(w, 0, 120 * MIN);
    clock.set(at(-5 * MIN));
    await post(`/sessions/${id}/open`, w.asprak.idToken);
    await sendsSettle(1); // the opening push
    recorder.sends = [];
    clock.set(at(15 * MIN));
    const location = { latitude: LAT + 10 / M_PER_DEG_LAT, longitude: LNG, accuracyM: 12, capturedAt: new Date(clock.now().getTime() - 1000).toISOString(), mocked: false };
    const res = await post(`/sessions/${id}/attendance`, w.ani.idToken, { location });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data.fine).toBeTruthy();
    // Retrying the check-in returns the existing attendance and creates no second fine push.
    await post(`/sessions/${id}/attendance`, w.ani.idToken, { location });
    await sendsSettle(1);
    const [sent] = recorder.sends;
    expect(sent).toMatchObject({ tokens: [tokenOf(w.ani)], title: 'Denda keterlambatan', data: { kind: 'fine' } });
    expectNoPrivateData(sent!);
  });

  it.each([
    ['paymentSucceeded', 'Pembayaran berhasil'],
    ['paymentFailed', 'Pembayaran gagal'],
    ['paymentExpired', 'Tautan pembayaran kedaluwarsa'],
  ] as const)('%s goes to the bill owner only, with no payment data', async (name, title) => {
    const w = await world();
    const sessionId = await createSession(w, 0, 120 * MIN);
    await events[name]({ fineId: `${sessionId}_${w.ani.uid}`, uid: w.ani.uid, sessionId });
    expect(recorder.sends).toHaveLength(1);
    const [sent] = recorder.sends;
    expect(sent).toMatchObject({ tokens: [tokenOf(w.ani)], title, data: { kind: 'fine' } });
    expectNoPrivateData(sent!, [`${sessionId}_${w.ani.uid}`]);
  });
});

describe('token lifecycle (NOT-003)', () => {
  it('removes tokens FCM reports as unregistered and keeps the others', async () => {
    const w = await world();
    const sessionId = await createSession(w, 0, 120 * MIN);
    recorder.invalid.add(tokenOf(w.ani));
    await events.sessionFirstOpened({ sessionId, labId: w.labId, courseId: w.courseId, title: 'Praktikum Jaringan' });
    expect(await tokenDoc(tokenOf(w.ani))).toBeUndefined();
    expect(await tokenDoc(tokenOf(w.budi))).toMatchObject({ uid: w.budi.uid });
  });

  it('a signed-out device gets nothing', async () => {
    const w = await world();
    const sessionId = await createSession(w, 0, 120 * MIN);
    await del(w.ani.idToken, { token: tokenOf(w.ani) });
    await events.fineCreated({ fineId: `${sessionId}_${w.ani.uid}`, uid: w.ani.uid, sessionId });
    expect(recorder.sends).toHaveLength(0);
  });

  it('without a configured gateway the events do nothing and never throw', async () => {
    const w = await world();
    const sessionId = await createSession(w, 0, 120 * MIN);
    const quiet = createPushEvents({ db: () => db, push: () => null });
    await expect(quiet.sessionFirstOpened({ sessionId, labId: w.labId, courseId: w.courseId, title: 'x' })).resolves.toBeUndefined();
    expect(recorder.sends).toHaveLength(0);
  });
});
