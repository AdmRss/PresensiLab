import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { noopEvents, type DomainEvents } from '../../src/lib/events';
import { adminForTests, appForTests, bearer, signUp, testClock, uniq } from './helpers';

// Sessions (SCH-002, SES-001/002) and GPS check-in (ATT-002/003/008, FIN-001) against the
// emulators, with a controlled server clock. T0 = 2030-03-04 08:00 WIB.

const T0 = new Date('2030-03-04T01:00:00.000Z');
const MIN = 60_000;
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);
const LAT = -7.0489;
const LNG = 110.4381;
const M_PER_DEG_LAT = (Math.PI / 180) * 6_371_008.8;

const clock = testClock(at(-24 * 60 * MIN));
const events: DomainEvents = { ...noopEvents, sessionFirstOpened: vi.fn(async () => {}), sessionChanged: vi.fn(async () => {}) };
const app = appForTests({ clock, events });
const { db } = adminForTests();

type User = Awaited<ReturnType<typeof signUp>>;
type World = { courseId: string; labId: string; asprak: User; ani: User; budi: User; outsider: User };

async function world(grace = 10): Promise<World> {
  const [asprak, ani, budi, outsider] = await Promise.all([signUp(), signUp(), signUp(), signUp()]);
  const courseId = uniq('C');
  const labId = uniq('LAB');
  await db.doc(`courses/${courseId}`).set({ code: courseId, name: 'Jaringan Komputer', archived: false });
  await db.doc(`labs/${labId}`).set({
    courseId, code: labId, name: 'Lab B2', locationLabel: 'Gedung B lantai 2', latitude: LAT, longitude: LNG,
    radiusM: 50, gracePeriodMin: grace, fineAmountIdr: 5000, archived: false,
  });
  await db.doc(`assistant_assignments/${labId}_${asprak.uid}`).set({ courseId, labId, uid: asprak.uid, active: true, name: 'Citra', nim: 'A003' });
  for (const [u, name, nim] of [[ani, 'Ani', 'P001'], [budi, 'Budi', 'P002']] as const) {
    await db.doc(`student_memberships/${courseId}_${u.uid}`).set({ courseId, labId, uid: u.uid, active: true, name, nim });
  }
  return { courseId, labId, asprak, ani, budi, outsider };
}

const sessionBody = (labId: string, startOffset = 0, endOffset = 120 * MIN, extra: Record<string, unknown> = {}) => ({
  labId, title: 'Praktikum Jaringan', classLabel: 'IF-47-01', startAt: at(startOffset).toISOString(), endAt: at(endOffset).toISOString(), ...extra,
});

async function createSession(w: World, startOffset = 0, endOffset = 120 * MIN, token = w.asprak.idToken) {
  clock.set(at(-24 * 60 * MIN));
  const res = await request(app).post('/api/v1/sessions').set(bearer(token)).send(sessionBody(w.labId, startOffset, endOffset));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.data.id as string;
}

const post = (path: string, token: string, body: unknown = {}) => request(app).post(`/api/v1${path}`).set(bearer(token)).send(body as object);

async function openAt(w: World, sessionId: string, offset = -5 * MIN) {
  clock.set(at(offset));
  const res = await post(`/sessions/${sessionId}/open`, w.asprak.idToken);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.data;
}

const location = (metresNorth = 10, over: Record<string, unknown> = {}) => ({
  location: {
    latitude: LAT + metresNorth / M_PER_DEG_LAT,
    longitude: LNG,
    accuracyM: 12,
    capturedAt: new Date(clock.now().getTime() - 1000).toISOString(),
    mocked: false,
    ...over,
  },
});

// The body is built after the clock moves, so capturedAt is fresh relative to server time.
async function checkInAt(user: User, sessionId: string, offset: number, metresNorth = 10) {
  clock.set(at(offset));
  return post(`/sessions/${sessionId}/attendance`, user.idToken, location(metresNorth));
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('emulator only');
});
beforeEach(() => vi.clearAllMocks());

describe('POST /sessions (SCH-002)', () => {
  it('assigned Asprak creates a session; local date, assignee and status derived by the server', async () => {
    const w = await world();
    clock.set(at(-60 * MIN));
    const res = await post('/sessions', w.asprak.idToken, sessionBody(w.labId, 0, 120 * MIN, { pertemuan: 8 }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ courseId: w.courseId, labId: w.labId, pertemuan: 8, localDate: '2030-03-04', status: 'scheduled', assignedAsprakUids: [w.asprak.uid], policySnapshot: null });
  });

  it('refuses a Praktikan, an outsider and a client-supplied status or course', async () => {
    const w = await world();
    expect((await post('/sessions', w.ani.idToken, sessionBody(w.labId))).status).toBe(403);
    expect((await post('/sessions', w.outsider.idToken, sessionBody(w.labId))).status).toBe(403);
    const extra = await post('/sessions', w.asprak.idToken, sessionBody(w.labId, 0, 60 * MIN, { status: 'open', courseId: 'X' }));
    expect(extra.status).toBe(400);
    expect(Object.keys(extra.body.error.fieldErrors)).toEqual(expect.arrayContaining(['status', 'courseId']));
  });

  it('rejects invalid intervals and a start in the past', async () => {
    const w = await world();
    clock.set(at(-60 * MIN));
    expect((await post('/sessions', w.asprak.idToken, sessionBody(w.labId, 60 * MIN, 60 * MIN))).body.error.code).toBe('VALIDATION_FAILED');
    expect((await post('/sessions', w.asprak.idToken, sessionBody(w.labId, 0, 7 * 60 * MIN))).status).toBe(400);
    clock.set(at(1));
    const past = await post('/sessions', w.asprak.idToken, sessionBody(w.labId));
    expect(past.status).toBe(422);
    expect(past.body.error.code).toBe('SESSION_IN_PAST');
  });

  it('rejects an overlap in the same lab but allows a session touching the boundary', async () => {
    const w = await world();
    await createSession(w, 0, 120 * MIN);
    const overlap = await post('/sessions', w.asprak.idToken, sessionBody(w.labId, 119 * MIN, 180 * MIN));
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('SESSION_CONFLICT_LAB');
    expect((await post('/sessions', w.asprak.idToken, sessionBody(w.labId, 120 * MIN, 180 * MIN))).status).toBe(201);
  });

  it('rejects an overlap for the same Asprak in another lab', async () => {
    const w = await world();
    await createSession(w, 0, 120 * MIN);
    const lab2 = uniq('LAB');
    await db.doc(`labs/${lab2}`).set({ courseId: w.courseId, code: lab2, name: 'Lab C', locationLabel: 'C', latitude: LAT, longitude: LNG, radiusM: 50, gracePeriodMin: 10, fineAmountIdr: 5000, archived: false });
    await db.doc(`assistant_assignments/${lab2}_${w.asprak.uid}`).set({ courseId: w.courseId, labId: lab2, uid: w.asprak.uid, active: true, name: 'Citra', nim: 'A003' });
    const res = await post('/sessions', w.asprak.idToken, sessionBody(lab2, 60 * MIN, 180 * MIN));
    expect(res.body.error.code).toBe('SESSION_CONFLICT_ASPRAK');
  });
});

describe('edit and archive', () => {
  it('edits before the first opening, then refuses after it; the change event fires after commit', async () => {
    const w = await world();
    const id = await createSession(w);
    const edit = await request(app).patch(`/api/v1/sessions/${id}`).set(bearer(w.asprak.idToken)).send({ title: 'Pertemuan 8', pertemuan: 8 });
    expect(edit.status).toBe(200);
    expect(edit.body.data).toMatchObject({ title: 'Pertemuan 8', pertemuan: 8 });
    expect(events.sessionChanged).toHaveBeenCalledTimes(1);
    await openAt(w, id);
    const after = await request(app).patch(`/api/v1/sessions/${id}`).set(bearer(w.asprak.idToken)).send({ title: 'X' });
    expect(after.body.error.code).toBe('SESSION_ALREADY_OPENED');
  });

  it('archives with a reason and an audit log; refuses when records exist', async () => {
    const w = await world();
    const id = await createSession(w);
    expect((await post(`/sessions/${id}/archive`, w.asprak.idToken, {})).status).toBe(400);
    const ok = await post(`/sessions/${id}/archive`, w.asprak.idToken, { reason: 'Jadwal ganda' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.archived).toBe(true);
    const audit = await db.collection('audit_logs').where('targetId', '==', id).get();
    expect(audit.docs.map((d) => d.get('action'))).toEqual(['session.archive']);

    const id2 = await createSession(w, 180 * MIN, 240 * MIN);
    await db.doc(`leave_requests/${id2}_${w.ani.uid}`).set({ sessionId: id2, uid: w.ani.uid, labId: w.labId, status: 'pending' });
    expect((await post(`/sessions/${id2}/archive`, w.asprak.idToken, { reason: 'Batal' })).body.error.code).toBe('SESSION_HAS_RECORDS');
  });
});

describe('open, close, reopen (SES-001/002, BR-005/008)', () => {
  it('opens from exactly 15 minutes before the start and freezes the policy snapshot once', async () => {
    const w = await world();
    const id = await createSession(w);
    clock.set(at(-15 * MIN - 1));
    expect((await post(`/sessions/${id}/open`, w.asprak.idToken)).body.error.code).toBe('OPEN_TOO_EARLY');
    expect((await post(`/sessions/${id}/open`, w.ani.idToken)).status).toBe(403);
    const opened = await openAt(w, id, -15 * MIN);
    expect(opened.status).toBe('open');
    expect(opened.policySnapshot).toMatchObject({ radiusM: 50, gracePeriodMin: 10, fineAmountIdr: 5000, labName: 'Lab B2', courseName: 'Jaringan Komputer', startAt: T0.toISOString() });
    expect(events.sessionFirstOpened).toHaveBeenCalledTimes(1);

    const again = await openAt(w, id, 0);
    expect(again.firstOpenedAt).toBe(opened.firstOpenedAt);
    expect(events.sessionFirstOpened).toHaveBeenCalledTimes(1);
  });

  it('cannot open after the scheduled end, nor open a closed session directly', async () => {
    const w = await world();
    const late = await createSession(w);
    clock.set(at(120 * MIN));
    expect((await post(`/sessions/${late}/open`, w.asprak.idToken)).body.error.code).toBe('SESSION_ENDED');

    const id = await createSession(w, 180 * MIN, 240 * MIN);
    await openAt(w, id, 175 * MIN);
    expect((await post(`/sessions/${id}/close`, w.ani.idToken)).status).toBe(403);
    expect((await post(`/sessions/${id}/close`, w.asprak.idToken)).body.data.status).toBe('closed');
    expect((await post(`/sessions/${id}/close`, w.asprak.idToken)).status).toBe(200); // idempotent
    expect((await post(`/sessions/${id}/open`, w.asprak.idToken)).body.error.code).toBe('SESSION_CLOSED');
  });

  it('reopens on the same day before the end with a reason; audited; no repeated opening event', async () => {
    const w = await world();
    const id = await createSession(w);
    await openAt(w, id);
    await post(`/sessions/${id}/close`, w.asprak.idToken);
    vi.clearAllMocks();
    clock.set(at(30 * MIN));
    expect((await post(`/sessions/${id}/reopen`, w.asprak.idToken, {})).status).toBe(400);
    const res = await post(`/sessions/${id}/reopen`, w.asprak.idToken, { reason: 'Praktikan terlambat ditutup' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('open');
    expect(events.sessionFirstOpened).not.toHaveBeenCalled();
    const audit = await db.collection('audit_logs').where('targetId', '==', id).get();
    expect(audit.docs.map((d) => d.get('action'))).toEqual(['session.reopen']);
    expect(audit.docs[0]?.get('actorUid')).toBe(w.asprak.uid);
  });

  it('refuses reopen at or after the scheduled end and on another day', async () => {
    const w = await world();
    const id = await createSession(w);
    await openAt(w, id);
    await post(`/sessions/${id}/close`, w.asprak.idToken);
    clock.set(at(120 * MIN));
    expect((await post(`/sessions/${id}/reopen`, w.asprak.idToken, { reason: 'Coba lagi' })).body.error.code).toBe('REOPEN_NOT_ALLOWED');

    const id2 = await createSession(w, 14 * 60 * MIN, 16 * 60 * MIN); // 22:00-24:00 WIB
    await openAt(w, id2, 14 * 60 * MIN);
    await post(`/sessions/${id2}/close`, w.asprak.idToken);
    clock.set(at(17 * 60 * MIN)); // 01:00 WIB next day, also after end
    expect((await post(`/sessions/${id2}/reopen`, w.asprak.idToken, { reason: 'Coba lagi' })).status).toBe(422);
  });
});

describe('POST /sessions/:id/attendance (ATT-002/003/008, FIN-001)', () => {
  it('exact cutoff (start + grace) is on time with no fine', async () => {
    const w = await world();
    const id = await createSession(w);
    await openAt(w, id);
    const res = await checkInAt(w.ani, id, 10 * MIN);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data.attendance).toMatchObject({ status: 'on_time', checkedInAt: at(10 * MIN).toISOString(), fineId: null });
    expect(res.body.data.fine).toBeNull();
    const doc = await db.doc(`attendance/${id}_${w.ani.uid}`).get();
    expect(doc.data()).toMatchObject({ status: 'on_time', name: 'Ani', nim: 'P001', labId: w.labId, source: 'gps' });
    expect((await db.doc(`fines/${id}_${w.ani.uid}`).get()).exists).toBe(false);
  });

  it('one second after the cutoff is late and creates one fine with the snapshot amount', async () => {
    const w = await world();
    const id = await createSession(w);
    await openAt(w, id);
    const res = await checkInAt(w.budi, id, 10 * MIN + 1000);
    expect(res.body.data.attendance.status).toBe('late');
    expect(res.body.data.fine).toEqual({ id: `${id}_${w.budi.uid}`, amountIdr: 5000, status: 'unpaid' });
    const fine = await db.doc(`fines/${id}_${w.budi.uid}`).get();
    expect(fine.data()).toMatchObject({ attendanceId: `${id}_${w.budi.uid}`, amountIdr: 5000, status: 'unpaid', uid: w.budi.uid, courseId: w.courseId });
  });

  it('distance just inside the radius passes; just outside fails without writing anything', async () => {
    const w = await world();
    const id = await createSession(w);
    await openAt(w, id);
    const out = await checkInAt(w.ani, id, 0, 50.5);
    expect(out.status).toBe(422);
    expect(out.body.error.code).toBe('OUTSIDE_RADIUS');
    expect((await db.doc(`attendance/${id}_${w.ani.uid}`).get()).exists).toBe(false);
    expect((await checkInAt(w.ani, id, 0, 49.5)).status).toBe(201);
  });

  it.each([
    ['stale reading', { capturedAt: '2030-03-04T00:59:00.000Z' }, 'LOCATION_STALE'],
    ['inaccurate reading', { accuracyM: 80 }, 'LOCATION_INACCURATE'],
    ['missing accuracy', { accuracyM: null }, 'LOCATION_INACCURATE'],
    ['mocked reading', { mocked: true }, 'LOCATION_MOCKED'],
    ['missing coordinates', { latitude: null }, 'INVALID_COORDINATES'],
  ])('rejects a %s', async (_label, over, code) => {
    const w = await world();
    const id = await createSession(w);
    await openAt(w, id);
    clock.set(at(MIN));
    const res = await post(`/sessions/${id}/attendance`, w.ani.idToken, location(10, over));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe(code);
  });

  it('refuses unopened, closed and ended sessions, non-members and repeats', async () => {
    const w = await world();
    const id = await createSession(w);
    expect((await checkInAt(w.ani, id, -MIN)).body.error.code).toBe('SESSION_NOT_OPEN');
    await openAt(w, id);
    expect((await checkInAt(w.outsider, id, 0)).body.error.code).toBe('NOT_MEMBER');
    expect((await checkInAt(w.asprak, id, 0)).status).toBe(403);
    expect((await checkInAt(w.ani, id, 120 * MIN)).body.error.code).toBe('SESSION_ENDED');
    expect((await checkInAt(w.ani, id, 0)).status).toBe(201);
    const repeat = await checkInAt(w.ani, id, MIN);
    expect(repeat.status).toBe(409);
    expect(repeat.body.error.code).toBe('ALREADY_ATTENDED');
    await post(`/sessions/${id}/close`, w.asprak.idToken);
    expect((await checkInAt(w.budi, id, 2 * MIN)).body.error.code).toBe('SESSION_NOT_OPEN');
  });

  it('two concurrent check-ins create exactly one attendance and at most one fine', async () => {
    const w = await world();
    const id = await createSession(w);
    await openAt(w, id);
    clock.set(at(20 * MIN));
    const [a, b] = await Promise.all([
      post(`/sessions/${id}/attendance`, w.budi.idToken, location()),
      post(`/sessions/${id}/attendance`, w.budi.idToken, location()),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const attendance = await db.collection('attendance').where('sessionId', '==', id).get();
    const fines = await db.collection('fines').where('sessionId', '==', id).get();
    expect(attendance.size).toBe(1);
    expect(fines.size).toBe(1);
  });

  it('withdraws a pending leave atomically; an approved leave blocks check-in', async () => {
    const w = await world();
    const id = await createSession(w);
    await db.doc(`leave_requests/${id}_${w.ani.uid}`).set({ sessionId: id, uid: w.ani.uid, labId: w.labId, status: 'pending' });
    await db.doc(`leave_requests/${id}_${w.budi.uid}`).set({ sessionId: id, uid: w.budi.uid, labId: w.labId, status: 'approved' });
    await openAt(w, id);
    expect((await checkInAt(w.ani, id, 0)).status).toBe(201);
    expect((await db.doc(`leave_requests/${id}_${w.ani.uid}`).get()).get('status')).toBe('withdrawn');
    const blocked = await checkInAt(w.budi, id, 0);
    expect(blocked.body.error.code).toBe('APPROVED_LEAVE');
    expect((await db.doc(`attendance/${id}_${w.budi.uid}`).get()).exists).toBe(false);
  });

  it('reopen keeps the original cutoff and fine amount even after the lab policy changes', async () => {
    const w = await world();
    const id = await createSession(w);
    await openAt(w, id);
    await post(`/sessions/${id}/close`, w.asprak.idToken);
    await db.doc(`labs/${w.labId}`).update({ gracePeriodMin: 60, fineAmountIdr: 9000, radiusM: 500 });
    clock.set(at(11 * MIN));
    expect((await post(`/sessions/${id}/reopen`, w.asprak.idToken, { reason: 'Dibuka ulang' })).status).toBe(200);
    const res = await checkInAt(w.ani, id, 11 * MIN);
    expect(res.body.data.attendance.status).toBe('late');
    expect(res.body.data.fine.amountIdr).toBe(5000);
    expect((await checkInAt(w.budi, id, 11 * MIN, 100)).body.error.code).toBe('OUTSIDE_RADIUS');
  });
});

describe('Praktikan transfer is prospective (LAB-003, A-007, A-016)', () => {
  it('after a transfer: history and schedules unchanged, old lab refuses check-in, new lab accepts', async () => {
    const w = await world();
    const aslab = await signUp();
    await db.doc(`course_managers/${w.courseId}_${aslab.uid}`).set({ courseId: w.courseId, uid: aslab.uid, active: true });
    const labB = uniq('LAB');
    await db.doc(`labs/${labB}`).set({
      courseId: w.courseId, code: labB, name: 'Lab C3', locationLabel: 'Gedung C', latitude: LAT, longitude: LNG,
      radiusM: 50, gracePeriodMin: 10, fineAmountIdr: 7000, archived: false,
    });
    await db.doc(`assistant_assignments/${labB}_${w.asprak.uid}`).set({ courseId: w.courseId, labId: labB, uid: w.asprak.uid, active: true, name: 'Citra', nim: 'A003' });

    const s1 = await createSession(w, 0, 120 * MIN);
    const s2 = await createSession(w, 130 * MIN, 250 * MIN);
    clock.set(at(-24 * 60 * MIN));
    const s3Res = await post('/sessions', w.asprak.idToken, sessionBody(labB, 260 * MIN, 380 * MIN));
    expect(s3Res.status, JSON.stringify(s3Res.body)).toBe(201);
    const s3 = s3Res.body.data.id as string;

    // History in the old lab: a late check-in with its fine.
    await openAt(w, s1);
    expect((await checkInAt(w.ani, s1, 20 * MIN)).body.data.attendance.status).toBe('late');
    clock.set(at(121 * MIN));
    expect((await post(`/sessions/${s1}/close`, w.asprak.idToken)).status).toBe(200);
    const sessionBefore = (await db.doc(`sessions/${s1}`).get()).data();

    clock.set(at(125 * MIN));
    const moved = await post(`/memberships/${w.courseId}_${w.ani.uid}/transfer`, aslab.idToken, { targetLabId: labB, reason: 'Bentrok jadwal' });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);

    // AC02/AC03: records and schedules keep their lab.
    expect((await db.doc(`attendance/${s1}_${w.ani.uid}`).get()).get('labId')).toBe(w.labId);
    expect((await db.doc(`fines/${s1}_${w.ani.uid}`).get()).data()).toMatchObject({ labId: w.labId, amountIdr: 5000, status: 'unpaid' });
    expect((await db.doc(`sessions/${s1}`).get()).data()).toEqual(sessionBefore);
    expect((await db.doc(`sessions/${s2}`).get()).get('labId')).toBe(w.labId);

    // AC01: future eligibility follows the membership.
    await openAt(w, s2, 125 * MIN);
    const refused = await checkInAt(w.ani, s2, 131 * MIN);
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('NOT_MEMBER');
    expect((await checkInAt(w.budi, s2, 132 * MIN)).status).toBe(201);
    clock.set(at(251 * MIN));
    expect((await post(`/sessions/${s2}/close`, w.asprak.idToken)).status).toBe(200);

    await openAt(w, s3, 255 * MIN);
    const accepted = await checkInAt(w.ani, s3, 262 * MIN);
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(201);
    expect(accepted.body.data.attendance.status).toBe('on_time');
  });
});
