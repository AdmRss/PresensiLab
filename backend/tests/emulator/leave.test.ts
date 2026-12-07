import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnalyzerError, type LeaveAnalyzer } from '../../src/adapters/ai';
import type { Background } from '../../src/lib/background';
import { noopEvents, type DomainEvents } from '../../src/lib/events';
import { adminForTests, appForTests, bearer, signUp, testClock, uniq } from './helpers';

// Leave requests (LEA-001..004, BR-012) and the post-commit AI analysis (LEA-002) against the
// emulators. The analyzer here is a test-only double: it never counts as V-002 evidence.

const T0 = new Date('2030-05-06T01:00:00.000Z'); // 08:00 WIB
const MIN = 60_000;
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);
const LAT = -7.0489;
const LNG = 110.4381;
const M_PER_DEG_LAT = (Math.PI / 180) * 6_371_008.8;

const clock = testClock(at(-24 * 60 * MIN));
const events: DomainEvents = { ...noopEvents, leaveDecided: vi.fn(async () => {}) };
const analyze = vi.fn<LeaveAnalyzer['analyze']>();
const analyzer: LeaveAnalyzer = { model: 'test-model', analyze };
let backgroundWork: Promise<void>[] = [];
const background: Background = (_name, task) => {
  backgroundWork.push(task());
};
const settleBackground = async () => {
  const work = backgroundWork;
  backgroundWork = [];
  await Promise.all(work);
};
const app = appForTests({ clock, events, analyzer: () => analyzer, background });
const { db } = adminForTests();

type User = Awaited<ReturnType<typeof signUp>>;
type World = { courseId: string; labId: string; asprak: User; otherAsprak: User; ani: User; budi: User; outsider: User };

async function world(): Promise<World> {
  const [asprak, otherAsprak, ani, budi, outsider] = await Promise.all([signUp(), signUp(), signUp(), signUp(), signUp()]);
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
  await db.doc(`assistant_assignments/${otherLab}_${otherAsprak.uid}`).set({ courseId, labId: otherLab, uid: otherAsprak.uid, active: true, name: 'Dodi', nim: 'A004' });
  for (const [u, name, nim] of [[ani, 'Ani', 'P001'], [budi, 'Budi', 'P002']] as const) {
    await db.doc(`student_memberships/${courseId}_${u.uid}`).set({ courseId, labId, uid: u.uid, active: true, name, nim });
  }
  return { courseId, labId, asprak, otherAsprak, ani, budi, outsider };
}

const post = (path: string, token: string, body: unknown = {}) => request(app).post(`/api/v1${path}`).set(bearer(token)).send(body as object);

async function createSession(w: World) {
  clock.set(at(-24 * 60 * MIN));
  const res = await post('/sessions', w.asprak.idToken, {
    labId: w.labId, title: 'Praktikum Jaringan', classLabel: 'IF-47-01', startAt: at(0).toISOString(), endAt: at(120 * MIN).toISOString(),
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.data.id as string;
}

async function submit(user: User, sessionId: string, offset = -60 * MIN, reason = 'Demam tinggi sejak semalam') {
  clock.set(at(offset));
  return post(`/sessions/${sessionId}/leave`, user.idToken, { reason });
}

async function checkIn(user: User, sessionId: string) {
  return post(`/sessions/${sessionId}/attendance`, user.idToken, {
    location: { latitude: LAT + 10 / M_PER_DEG_LAT, longitude: LNG, accuracyM: 12, capturedAt: new Date(clock.now().getTime() - 1000).toISOString(), mocked: false },
  });
}

const leaveDoc = async (id: string) => (await db.doc(`leave_requests/${id}`).get()).data();

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('emulator only');
});
beforeEach(async () => {
  await settleBackground();
  vi.clearAllMocks();
  analyze.mockResolvedValue({ category: 'sakit', sentiment: 'negatif' });
});

describe('POST /sessions/:id/leave (LEA-001, BR-012)', () => {
  it('saves first with aiStatus=pending, then stores the validated analysis after commit', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    const res = await submit(w.ani, sessionId);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({ id: `${sessionId}_${w.ani.uid}`, status: 'pending', aiStatus: 'pending' });
    expect(res.body.data.reason).toBeUndefined();
    await settleBackground();
    expect(analyze).toHaveBeenCalledWith('Demam tinggi sejak semalam');
    expect(await leaveDoc(res.body.data.id)).toMatchObject({
      status: 'pending', aiStatus: 'completed', category: 'sakit', sentiment: 'negatif', aiModel: 'test-model', sessionTitle: 'Praktikum Jaringan',
    });
  });

  it('closes at the scheduled start (cutoff inclusive) and needs a non-empty reason', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    const cutoff = await submit(w.ani, sessionId, 0);
    expect(cutoff.status).toBe(422);
    expect(cutoff.body.error.code).toBe('LEAVE_CUTOFF');
    expect((await submit(w.budi, sessionId, -1, '   ')).status).toBe(400);
    expect((await submit(w.budi, sessionId, -1)).status).toBe(201);
  });

  it('refuses non-members and the Asprak; allows one request per student and session', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    expect((await submit(w.outsider, sessionId)).body.error.code).toBe('NOT_MEMBER');
    expect((await submit(w.asprak, sessionId)).status).toBe(403);
    expect((await submit(w.ani, sessionId)).status).toBe(201);
    const dup = await submit(w.ani, sessionId);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('LEAVE_ALREADY_EXISTS');
  });

  it('no resubmission after rejection or withdrawal', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    const first = await submit(w.ani, sessionId);
    expect((await post(`/leave/${first.body.data.id}/decision`, w.asprak.idToken, { decision: 'rejected' })).status).toBe(200);
    expect((await submit(w.ani, sessionId)).body.error.code).toBe('LEAVE_ALREADY_EXISTS');

    // Withdrawn by check-in (BR-012): no new request either.
    await submit(w.budi, sessionId);
    clock.set(at(-5 * MIN));
    expect((await post(`/sessions/${sessionId}/open`, w.asprak.idToken)).status).toBe(200);
    expect((await checkIn(w.budi, sessionId)).status).toBe(201);
    expect((await leaveDoc(`${sessionId}_${w.budi.uid}`))?.status).toBe('withdrawn');
    expect((await submit(w.budi, sessionId, -1)).status).toBe(409);
  });

  it('refuses a leave when attendance already exists', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    await db.doc(`attendance/${sessionId}_${w.ani.uid}`).set({ sessionId, uid: w.ani.uid, status: 'on_time' });
    expect((await submit(w.ani, sessionId)).body.error.code).toBe('ATTENDANCE_EXISTS');
  });
});

describe('POST /leave/:id/decision (LEA-003/004)', () => {
  it('approval writes an excused attendance and no fine; audited; event after commit', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    const { body } = await submit(w.ani, sessionId);
    clock.set(at(-30 * MIN));
    const res = await post(`/leave/${body.data.id}/decision`, w.asprak.idToken, { decision: 'approved' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.status).toBe('approved');
    const attendance = (await db.doc(`attendance/${sessionId}_${w.ani.uid}`).get()).data();
    expect(attendance).toMatchObject({ status: 'excused', source: 'leave', fineId: null, name: 'Ani', nim: 'P001', sessionTitle: 'Praktikum Jaringan' });
    expect((await db.doc(`fines/${sessionId}_${w.ani.uid}`).get()).exists).toBe(false);
    const audit = await db.collection('audit_logs').where('targetId', '==', body.data.id).get();
    expect(audit.docs.map((d) => d.get('action'))).toEqual(['leave.decide']);
    expect(events.leaveDecided).toHaveBeenCalledWith({ leaveId: body.data.id, uid: w.ani.uid, sessionId, decision: 'approved' });
  });

  it('the decision is final; only the assigned Asprak decides', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    const { body } = await submit(w.ani, sessionId);
    expect((await post(`/leave/${body.data.id}/decision`, w.otherAsprak.idToken, { decision: 'approved' })).status).toBe(403);
    expect((await post(`/leave/${body.data.id}/decision`, w.ani.idToken, { decision: 'approved' })).status).toBe(403);
    expect((await post(`/leave/${body.data.id}/decision`, w.asprak.idToken, { decision: 'maybe' })).status).toBe(400);
    expect((await post(`/leave/${body.data.id}/decision`, w.asprak.idToken, { decision: 'rejected' })).status).toBe(200);
    const again = await post(`/leave/${body.data.id}/decision`, w.asprak.idToken, { decision: 'approved' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('LEAVE_NOT_PENDING');
    expect((await db.doc(`attendance/${sessionId}_${w.ani.uid}`).get()).exists).toBe(false);
  });

  it('existing attendance blocks approval', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    const { body } = await submit(w.ani, sessionId);
    await db.doc(`attendance/${sessionId}_${w.ani.uid}`).set({ sessionId, uid: w.ani.uid, status: 'late' });
    const res = await post(`/leave/${body.data.id}/decision`, w.asprak.idToken, { decision: 'approved' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ATTENDANCE_EXISTS');
    expect((await leaveDoc(body.data.id))?.status).toBe('pending');
  });

  it('approval racing a check-in: exactly one wins', async () => {
    for (let round = 0; round < 3; round++) {
      const w = await world();
      const sessionId = await createSession(w);
      const { body } = await submit(w.ani, sessionId);
      clock.set(at(-5 * MIN));
      expect((await post(`/sessions/${sessionId}/open`, w.asprak.idToken)).status).toBe(200);
      const [approve, attend] = await Promise.all([
        post(`/leave/${body.data.id}/decision`, w.asprak.idToken, { decision: 'approved' }),
        checkIn(w.ani, sessionId),
      ]);
      const wins = [approve.status === 200, attend.status === 201].filter(Boolean).length;
      expect(wins, `${approve.status} ${JSON.stringify(approve.body)} / ${attend.status} ${JSON.stringify(attend.body)}`).toBe(1);
      const attendance = (await db.doc(`attendance/${sessionId}_${w.ani.uid}`).get()).data();
      const leave = await leaveDoc(body.data.id);
      if (approve.status === 200) {
        expect(attendance?.status).toBe('excused');
        expect(leave?.status).toBe('approved');
        expect(attend.body.error.code).toMatch(/APPROVED_LEAVE|ALREADY_ATTENDED/);
      } else {
        expect(attendance?.status).toBe('on_time');
        expect(leave?.status).toBe('withdrawn');
        expect(approve.status).toBe(409);
      }
    }
    // Three rounds of contended transactions; the emulator's lock waits make this slow under load.
  }, 60_000);
});

describe('AI analysis (LEA-002): supporting information only', () => {
  it.each([
    ['timeout', new AnalyzerError('TIMEOUT')],
    ['bad output', new AnalyzerError('BAD_OUTPUT')],
    ['unexpected error', new Error('boom')],
  ])('%s → aiStatus=failed; the request stays reviewable and can be retried', async (_name, failure) => {
    const w = await world();
    const sessionId = await createSession(w);
    analyze.mockRejectedValueOnce(failure);
    const { body } = await submit(w.ani, sessionId);
    await settleBackground();
    expect(await leaveDoc(body.data.id)).toMatchObject({ status: 'pending', aiStatus: 'failed' });
    expect((await leaveDoc(body.data.id))?.category).toBeUndefined();

    // Retry: assigned Asprak only.
    expect((await post(`/leave/${body.data.id}/analyze`, w.ani.idToken)).status).toBe(403);
    const retry = await post(`/leave/${body.data.id}/analyze`, w.asprak.idToken);
    expect(retry.status, JSON.stringify(retry.body)).toBe(200);
    expect(retry.body.data).toMatchObject({ aiStatus: 'completed', category: 'sakit', sentiment: 'negatif', status: 'pending' });
    const again = await post(`/leave/${body.data.id}/analyze`, w.asprak.idToken);
    expect(again.body.error.code).toBe('AI_NOT_RETRYABLE');

    // Still decidable whatever the AI said.
    expect((await post(`/leave/${body.data.id}/decision`, w.asprak.idToken, { decision: 'rejected' })).status).toBe(200);
  });

  it('a failed analysis does not block a decision; a late result never changes the decision', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    let release: (v: { category: 'keluarga'; sentiment: 'netral' }) => void = () => {};
    analyze.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const { body } = await submit(w.ani, sessionId);
    expect((await post(`/leave/${body.data.id}/decision`, w.asprak.idToken, { decision: 'approved' })).status).toBe(200);
    release({ category: 'keluarga', sentiment: 'netral' });
    await settleBackground();
    expect(await leaveDoc(body.data.id)).toMatchObject({ status: 'approved', aiStatus: 'completed', category: 'keluarga' });
  });

  it('a pending analysis is retryable only once it is stale (server stopped mid-analysis)', async () => {
    const w = await world();
    const sessionId = await createSession(w);
    analyze.mockImplementationOnce(() => new Promise(() => {}));
    const { body } = await submit(w.ani, sessionId);
    backgroundWork = []; // never settles: simulates a stopped server
    expect((await post(`/leave/${body.data.id}/analyze`, w.asprak.idToken)).body.error.code).toBe('AI_NOT_RETRYABLE');
    clock.set(at(-57 * MIN));
    expect((await post(`/leave/${body.data.id}/analyze`, w.asprak.idToken)).body.data.aiStatus).toBe('completed');
  });
});
