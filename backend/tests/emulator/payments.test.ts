import { createHash } from 'node:crypto';

import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { duitkuGateway } from '../../src/adapters/duitku';
import { noopEvents, type DomainEvents } from '../../src/lib/events';
import { adminForTests, appForTests, bearer, signUp, testClock, uniq } from './helpers';

// Fines checkout, status check and the Duitku callback (PAY-001..005, BR-013, D-029/D-030)
// against the emulators. The real Duitku adapter runs over a FAKE transport with a test key:
// signatures and parsing are exercised, but nothing here counts as sandbox evidence.

const MERCHANT = 'DTEST';
const KEY = 'test-only-key';
const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const T0 = new Date('2030-07-01T03:00:00.000Z');
const MIN = 60_000;
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);

// --- Fake Duitku (test-only) ---------------------------------------------------------------
type Mode = 'ok' | 'timeout' | 'reject';
const fake = {
  createMode: 'ok' as Mode,
  createDelayMs: 0,
  invoices: new Map<string, { amount: number; statusCode: string | null }>(),
  createCalls: 0,
  statusDown: false,
  reset() {
    this.createMode = 'ok';
    this.createDelayMs = 0;
    this.invoices.clear();
    this.createCalls = 0;
    this.statusDown = false;
  },
};
const jsonRes = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const fakeFetch = (async (url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body)) as Record<string, unknown>;
  if (url.endsWith('/api/merchant/createInvoice')) {
    fake.createCalls += 1;
    if (fake.createDelayMs) await new Promise((r) => setTimeout(r, fake.createDelayMs));
    if (fake.createMode === 'timeout') throw Object.assign(new Error('timeout'), { name: 'TimeoutError' });
    if (fake.createMode === 'reject') return jsonRes(400, { statusCode: '01', statusMessage: 'Minimum amount' });
    const orderId = String(body.merchantOrderId);
    fake.invoices.set(orderId, { amount: Number(body.paymentAmount), statusCode: null });
    return jsonRes(200, { merchantCode: MERCHANT, reference: `REF-${orderId}`, paymentUrl: `https://sandbox.duitku.com/topup/${orderId}`, amount: String(body.paymentAmount), statusCode: '00', statusMessage: 'SUCCESS' });
  }
  if (url.endsWith('/api/merchant/transactionStatus')) {
    if (fake.statusDown) throw new TypeError('fetch failed');
    const orderId = String(body.merchantOrderId);
    const invoice = fake.invoices.get(orderId);
    if (!invoice || invoice.statusCode === null) return new Response('{"Message":"Transaction not found."}', { status: 400 });
    return jsonRes(200, { merchantOrderId: orderId, reference: `REF-${orderId}`, amount: String(invoice.amount), statusCode: invoice.statusCode, statusMessage: 'x' });
  }
  return jsonRes(404, {});
}) as typeof fetch;

const clock = testClock(T0);
const events: DomainEvents = { ...noopEvents, paymentSucceeded: vi.fn(async () => {}), paymentFailed: vi.fn(async () => {}), paymentExpired: vi.fn(async () => {}), fineCreated: vi.fn(async () => {}) };
const gateway = duitkuGateway({ merchantCode: MERCHANT, apiKey: KEY, fetchImpl: fakeFetch });
const app = appForTests({ clock, events, payments: () => gateway, publicBaseUrl: 'https://example.test' });
const { db } = adminForTests();

type User = Awaited<ReturnType<typeof signUp>>;

async function unpaidFine(amountIdr = 5000) {
  const [ani, other] = await Promise.all([signUp(), signUp()]);
  const sessionId = uniq('S');
  const fineId = `${sessionId}_${ani.uid}`;
  await db.doc(`fines/${fineId}`).set({
    sessionId, courseId: 'C1', labId: 'L1', uid: ani.uid, name: 'Ani Lestari', nim: 'P001', attendanceId: fineId,
    amountIdr, status: 'unpaid', activeAttemptId: null, sessionTitle: 'Praktikum Jaringan', sessionStartAt: T0, createdAt: T0,
  });
  return { ani, other, fineId };
}

const post = (path: string, user: User) => request(app).post(`/api/v1${path}`).set(bearer(user.idToken)).send({});
const fineDoc = async (id: string) => (await db.doc(`fines/${id}`).get()).data()!;
const paymentDoc = async (id: string) => (await db.doc(`payments/${id}`).get()).data()!;

function callbackFields(orderId: string, amount: number, resultCode = '00', key = KEY) {
  return {
    merchantCode: MERCHANT, amount: String(amount), merchantOrderId: orderId, productDetail: 'Denda', additionalParam: '',
    paymentCode: 'VC', resultCode, merchantUserId: '', reference: `REF-${orderId}`, signature: md5(`${MERCHANT}${amount}${orderId}${key}`), spUserHash: '',
  };
}
const sendCallback = (fields: Record<string, string>) => request(app).post('/api/v1/webhooks/duitku').type('form').send(fields);
const pay = (orderId: string) => {
  const invoice = fake.invoices.get(orderId)!;
  invoice.statusCode = '00';
};

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('emulator only');
});
beforeEach(() => {
  fake.reset();
  clock.set(T0);
  vi.clearAllMocks();
});

describe('POST /fines/:id/checkout (PAY-001/002)', () => {
  it('owner only; creates one pending attempt with a checkout URL and links it to the fine', async () => {
    const { ani, other, fineId } = await unpaidFine();
    expect((await post(`/fines/${fineId}/checkout`, other)).status).toBe(403);
    const res = await post(`/fines/${fineId}/checkout`, ani);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const { attempt } = res.body.data;
    expect(res.body.data.fineStatus).toBe('unpaid');
    expect(attempt).toMatchObject({ state: 'pending', checkoutUrl: `https://sandbox.duitku.com/topup/${attempt.orderId}`, expiresAt: at(60 * MIN).toISOString() });
    expect((await fineDoc(fineId)).activeAttemptId).toBe(attempt.orderId);
    expect(await paymentDoc(attempt.orderId)).toMatchObject({ fineId, uid: ani.uid, amountIdr: 5000, state: 'pending', providerReference: `REF-${attempt.orderId}` });
  });

  it('reuses a pending unexpired attempt (no second Duitku call)', async () => {
    const { ani, fineId } = await unpaidFine();
    const first = await post(`/fines/${fineId}/checkout`, ani);
    clock.set(at(30 * MIN));
    const second = await post(`/fines/${fineId}/checkout`, ani);
    expect(second.body.data.attempt.orderId).toBe(first.body.data.attempt.orderId);
    expect(fake.createCalls).toBe(1);
  });

  it('double tap: concurrent requests start at most one Duitku invoice', async () => {
    const { ani, fineId } = await unpaidFine();
    fake.createDelayMs = 300;
    const results = await Promise.all([post(`/fines/${fineId}/checkout`, ani), post(`/fines/${fineId}/checkout`, ani)]);
    expect(fake.createCalls).toBe(1);
    const ok = results.filter((r) => r.status === 200);
    expect(ok.length).toBeGreaterThanOrEqual(1);
    for (const r of results.filter((x) => x.status !== 200)) expect(r.body.error.code).toBe('PAYMENT_IN_PROGRESS');
    const attempts = await db.collection('payments').where('fineId', '==', fineId).get();
    expect(attempts.size).toBe(1);
  });

  it('an expired attempt is reconciled lazily and replaced by a new one', async () => {
    const { ani, fineId } = await unpaidFine();
    const first = await post(`/fines/${fineId}/checkout`, ani);
    clock.set(at(61 * MIN));
    const second = await post(`/fines/${fineId}/checkout`, ani);
    expect(second.status).toBe(200);
    expect(second.body.data.attempt.orderId).not.toBe(first.body.data.attempt.orderId);
    expect((await paymentDoc(first.body.data.attempt.orderId)).state).toBe('expired');
    // Bayar replaces the expired link at once, so no "link expired" push.
    expect(events.paymentExpired).not.toHaveBeenCalled();
  });

  it('a creation timeout leaves the attempt `creating`; Cek status fails it once nobody can pay it', async () => {
    const { ani, fineId } = await unpaidFine();
    fake.createMode = 'timeout';
    const res = await post(`/fines/${fineId}/checkout`, ani);
    expect(res.status).toBe(200);
    expect(res.body.data.attempt).toMatchObject({ state: 'creating', checkoutUrl: null });
    // Still in flight from the server's point of view: no second attempt, no failure yet.
    expect((await post(`/fines/${fineId}/checkout`, ani)).body.error.code).toBe('PAYMENT_IN_PROGRESS');
    expect((await post(`/fines/${fineId}/check-status`, ani)).body.data.attempt.state).toBe('creating');
    clock.set(at(2 * MIN));
    const status = await post(`/fines/${fineId}/check-status`, ani);
    expect(status.body.data.attempt.state).toBe('failed');
    expect((await fineDoc(fineId)).activeAttemptId).toBeNull();
    fake.createMode = 'ok';
    expect((await post(`/fines/${fineId}/checkout`, ani)).body.data.attempt.state).toBe('pending');
  });

  it('a Duitku rejection fails the attempt and answers 502', async () => {
    const { ani, fineId } = await unpaidFine();
    fake.createMode = 'reject';
    const res = await post(`/fines/${fineId}/checkout`, ani);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('PAYMENT_PROVIDER_ERROR');
    expect((await fineDoc(fineId)).activeAttemptId).toBeNull();
  });

  it('a paid fine cannot start a new attempt', async () => {
    const { ani, fineId } = await unpaidFine();
    const { body } = await post(`/fines/${fineId}/checkout`, ani);
    pay(body.data.attempt.orderId);
    expect((await sendCallback(callbackFields(body.data.attempt.orderId, 5000))).status).toBe(200);
    const again = await post(`/fines/${fineId}/checkout`, ani);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('FINE_ALREADY_PAID');
    expect(fake.createCalls).toBe(1);
  });

  it('answers 503 when the payment provider is not configured', async () => {
    const bare = appForTests({ clock });
    const { ani, fineId } = await unpaidFine();
    const res = await request(bare).post(`/api/v1/fines/${fineId}/checkout`).set(bearer(ani.idToken)).send({});
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('PAYMENT_UNAVAILABLE');
  });
});

describe('POST /webhooks/duitku (PAY-003, BR-013)', () => {
  async function pendingAttempt() {
    const ctx = await unpaidFine();
    const { body } = await post(`/fines/${ctx.fineId}/checkout`, ctx.ani);
    return { ...ctx, orderId: body.data.attempt.orderId as string };
  }

  it('a verified success settles payment and fine together; acknowledged with HTTP 200 after commit', async () => {
    const { fineId, orderId, ani } = await pendingAttempt();
    pay(orderId);
    clock.set(at(10 * MIN));
    const res = await sendCallback(callbackFields(orderId, 5000));
    expect(res.status).toBe(200);
    expect(res.text).toBe('');
    expect(await fineDoc(fineId)).toMatchObject({ status: 'paid', activeAttemptId: orderId });
    expect((await fineDoc(fineId)).paidAt.toDate()).toEqual(at(10 * MIN));
    expect(await paymentDoc(orderId)).toMatchObject({ state: 'success', providerStatus: '00' });
    expect(events.paymentSucceeded).toHaveBeenCalledWith({ fineId, uid: ani.uid, sessionId: fineId.split('_')[0] });
  });

  it('rejects an invalid signature, a foreign merchant and an unknown order without changes', async () => {
    const { fineId, orderId } = await pendingAttempt();
    pay(orderId);
    expect((await sendCallback(callbackFields(orderId, 5000, '00', 'wrong-key'))).status).toBe(400);
    expect((await sendCallback({ ...callbackFields(orderId, 5000), merchantCode: 'OTHER' })).status).toBe(400);
    expect((await sendCallback(callbackFields('PLUNKNOWN', 5000))).status).toBe(400);
    expect((await fineDoc(fineId)).status).toBe('unpaid');
    expect((await paymentDoc(orderId)).state).toBe('pending');
  });

  it('a correctly signed callback with the wrong amount never settles', async () => {
    const { fineId, orderId } = await pendingAttempt();
    pay(orderId);
    expect((await sendCallback(callbackFields(orderId, 1000))).status).toBe(400);
    expect((await fineDoc(fineId)).status).toBe('unpaid');
  });

  it('a duplicate callback is idempotent (one settlement, one event)', async () => {
    const { fineId, orderId } = await pendingAttempt();
    pay(orderId);
    clock.set(at(5 * MIN));
    expect((await sendCallback(callbackFields(orderId, 5000))).status).toBe(200);
    clock.set(at(9 * MIN));
    const [a, b] = await Promise.all([sendCallback(callbackFields(orderId, 5000)), sendCallback(callbackFields(orderId, 5000))]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect((await fineDoc(fineId)).paidAt.toDate()).toEqual(at(5 * MIN));
    expect(events.paymentSucceeded).toHaveBeenCalledTimes(1);
  });

  it('a verified success after local expiry is still accepted (late success)', async () => {
    const { fineId, orderId, ani } = await pendingAttempt();
    clock.set(at(61 * MIN));
    expect((await post(`/fines/${fineId}/check-status`, ani)).status).toBe(200);
    expect((await paymentDoc(orderId)).state).toBe('expired');
    // NOT-002 "action required": Cek status after expiry notifies the owner once.
    expect(events.paymentExpired).toHaveBeenCalledTimes(1);
    expect((await post(`/fines/${fineId}/check-status`, ani)).status).toBe(200);
    expect(events.paymentExpired).toHaveBeenCalledTimes(1);
    pay(orderId);
    clock.set(at(62 * MIN));
    expect((await sendCallback(callbackFields(orderId, 5000))).status).toBe(200);
    expect((await fineDoc(fineId)).status).toBe('paid');
    expect((await paymentDoc(orderId)).state).toBe('success');
  });

  it('a success callback still settles when the status query is unreachable', async () => {
    const { fineId, orderId } = await pendingAttempt();
    fake.statusDown = true;
    expect((await sendCallback(callbackFields(orderId, 5000))).status).toBe(200);
    expect((await fineDoc(fineId)).status).toBe('paid');
  });

  it('a failed-result callback fails the attempt, clears it from the fine and allows a new one', async () => {
    const { fineId, orderId, ani } = await pendingAttempt();
    fake.invoices.get(orderId)!.statusCode = '02';
    expect((await sendCallback(callbackFields(orderId, 5000, '02'))).status).toBe(200);
    expect((await paymentDoc(orderId)).state).toBe('failed');
    expect((await fineDoc(fineId)).activeAttemptId).toBeNull();
    expect(events.paymentFailed).toHaveBeenCalledTimes(1);
    expect((await post(`/fines/${fineId}/checkout`, ani)).body.data.attempt.orderId).not.toBe(orderId);
  });

  it('the browser return page never settles anything', async () => {
    const { fineId, orderId } = await pendingAttempt();
    pay(orderId);
    const res = await request(app).get(`/payments/return?merchantOrderId=${orderId}&resultCode=00`);
    expect(res.status).toBe(200);
    expect((await fineDoc(fineId)).status).toBe('unpaid');
  });
});

describe('POST /fines/:id/check-status (PAY-005)', () => {
  it('reconciles a paid attempt; "not found" before expiry changes nothing (D-030)', async () => {
    const ctx = await unpaidFine();
    const { body } = await post(`/fines/${ctx.fineId}/checkout`, ctx.ani);
    const orderId = body.data.attempt.orderId as string;
    expect((await post(`/fines/${ctx.fineId}/check-status`, ctx.ani)).body.data.attempt.state).toBe('pending');
    expect((await post(`/fines/${ctx.fineId}/check-status`, ctx.other)).status).toBe(403);
    pay(orderId);
    const res = await post(`/fines/${ctx.fineId}/check-status`, ctx.ani);
    expect(res.body.data).toMatchObject({ fineStatus: 'paid', attempt: { orderId, state: 'success' } });
    expect(events.paymentSucceeded).toHaveBeenCalledTimes(1);
  });

  it('answers 503 when Duitku cannot be reached and changes nothing', async () => {
    const ctx = await unpaidFine();
    await post(`/fines/${ctx.fineId}/checkout`, ctx.ani);
    fake.statusDown = true;
    const res = await post(`/fines/${ctx.fineId}/check-status`, ctx.ani);
    expect(res.status).toBe(503);
  });
});

describe('fine snapshots (change A)', () => {
  it('a late check-in creates the fine with name and nim copied from the attendance, and emits fineCreated', async () => {
    const [asprak, ani] = await Promise.all([signUp(), signUp()]);
    const courseId = uniq('C');
    const labId = uniq('LAB');
    const lat = -7.0489;
    const lng = 110.4381;
    await db.doc(`courses/${courseId}`).set({ code: courseId, name: 'Jarkom', archived: false });
    await db.doc(`labs/${labId}`).set({ courseId, code: labId, name: 'Lab', locationLabel: 'B', latitude: lat, longitude: lng, radiusM: 50, gracePeriodMin: 10, fineAmountIdr: 7000, archived: false });
    await db.doc(`assistant_assignments/${labId}_${asprak.uid}`).set({ courseId, labId, uid: asprak.uid, active: true, name: 'Citra', nim: 'A003' });
    await db.doc(`student_memberships/${courseId}_${ani.uid}`).set({ courseId, labId, uid: ani.uid, active: true, name: 'Ani', nim: 'P001' });
    clock.set(at(-24 * 60 * MIN));
    const created = await request(app).post('/api/v1/sessions').set(bearer(asprak.idToken)).send({ labId, title: 'P1', classLabel: 'K1', startAt: at(0).toISOString(), endAt: at(120 * MIN).toISOString() });
    const sessionId = created.body.data.id as string;
    clock.set(at(-5 * MIN));
    await request(app).post(`/api/v1/sessions/${sessionId}/open`).set(bearer(asprak.idToken)).send({});
    clock.set(at(30 * MIN));
    const res = await request(app).post(`/api/v1/sessions/${sessionId}/attendance`).set(bearer(ani.idToken)).send({
      location: { latitude: lat, longitude: lng, accuracyM: 10, capturedAt: new Date(clock.now().getTime() - 1000).toISOString(), mocked: false },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const fine = await fineDoc(`${sessionId}_${ani.uid}`);
    expect(fine).toMatchObject({ name: 'Ani', nim: 'P001', amountIdr: 7000, status: 'unpaid' });
    expect(events.fineCreated).toHaveBeenCalledWith({ fineId: `${sessionId}_${ani.uid}`, uid: ani.uid, sessionId });
  });
});
