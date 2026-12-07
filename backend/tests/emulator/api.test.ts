import { Timestamp } from 'firebase-admin/firestore';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

import { adminForTests, appForTests, bearer, seedCourseWithAslab, signUp, uniq } from './helpers';

// API tests against the Auth + Firestore emulators with real emulator-issued ID tokens:
// happy paths plus wrong role, wrong course, missing token and conflicting state per route.

type User = Awaited<ReturnType<typeof signUp>> & { nim?: string };

const app = appForTests();
const { db } = adminForTests();

const validLab = (courseId: string, code = uniq('L')) => ({
  courseId,
  code,
  name: `Lab ${code}`,
  locationLabel: 'Gedung B lantai 2',
  latitude: -7.0489,
  longitude: 110.4381,
  radiusM: 50,
  gracePeriodMin: 10,
  fineAmountIdr: 10000,
});

async function registered(name: string): Promise<User> {
  const user: User = await signUp();
  user.nim = uniq('0');
  const res = await request(app).post('/api/v1/profiles/initialize').set(bearer(user.idToken)).send({ nim: user.nim, name });
  expect(res.status).toBe(200);
  return user;
}

let aslab: User;
let aslabOther: User;
let courseId: string;
let otherCourseId: string;

beforeAll(async () => {
  aslab = await registered('Aslab Satu');
  aslabOther = await registered('Aslab Dua');
  courseId = await seedCourseWithAslab(aslab.uid);
  otherCourseId = await seedCourseWithAslab(aslabOther.uid);
});

async function createLab(token: string, course = courseId) {
  const res = await request(app).post('/api/v1/labs').set(bearer(token)).send(validLab(course));
  expect(res.status).toBe(201);
  return res.body.data as { id: string; code: string };
}

describe('auth middleware', () => {
  it('rejects a missing token and a forged token with 401', async () => {
    expect((await request(app).post('/api/v1/profiles/initialize').send({ nim: '001', name: 'A' })).status).toBe(401);
    const forged = await request(app).post('/api/v1/profiles/initialize').set(bearer('not-a-token')).send({ nim: '001', name: 'A' });
    expect(forged.status).toBe(401);
    expect(forged.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /profiles/initialize', () => {
  it('creates users/{uid} and nim_index/{nim} together, with email from the token', async () => {
    const user = await signUp();
    const nim = uniq('00');
    const res = await request(app).post('/api/v1/profiles/initialize').set(bearer(user.idToken)).send({ nim, name: 'Ani' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ uid: user.uid, nim, name: 'Ani', email: user.email });
    expect((await db.doc(`nim_index/${nim}`).get()).get('uid')).toBe(user.uid);
    expect((await db.doc(`users/${user.uid}`).get()).get('role')).toBeUndefined();
  });

  it('is idempotent for the same NIM and rejects a different NIM afterwards', async () => {
    const user = await registered('Budi');
    const again = await request(app).post('/api/v1/profiles/initialize').set(bearer(user.idToken)).send({ nim: user.nim, name: 'Budi' });
    expect(again.status).toBe(200);
    const other = await request(app).post('/api/v1/profiles/initialize').set(bearer(user.idToken)).send({ nim: uniq('9'), name: 'Budi' });
    expect(other.status).toBe(409);
    expect(other.body.error.code).toBe('PROFILE_EXISTS');
  });

  it('rejects a NIM registered by someone else', async () => {
    const first = await registered('Citra');
    const second = await signUp();
    const res = await request(app).post('/api/v1/profiles/initialize').set(bearer(second.idToken)).send({ nim: first.nim, name: 'Dodi' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NIM_TAKEN');
  });

  it('rejects client-supplied role or uid fields', async () => {
    const user = await signUp();
    const res = await request(app)
      .post('/api/v1/profiles/initialize')
      .set(bearer(user.idToken))
      .send({ nim: uniq('1'), name: 'Eka', role: 'aslab', uid: 'someone' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fieldErrors).sort()).toEqual(['role', 'uid']);
  });
});

describe('labs', () => {
  it('Aslab of the course creates, edits and archives a lab (audited)', async () => {
    const lab = await createLab(aslab.idToken);
    const stored = await db.doc(`labs/${lab.id}`).get();
    expect(stored.get('courseId')).toBe(courseId);
    expect((await db.doc(`lab_code_index/${lab.code}`).get()).get('labId')).toBe(lab.id);

    const patched = await request(app).patch(`/api/v1/labs/${lab.id}`).set(bearer(aslab.idToken)).send({ radiusM: 75, fineAmountIdr: 10000 });
    expect(patched.status).toBe(200);
    expect(patched.body.data.radiusM).toBe(75);
    // D-036: Rp10.000 is the minimum fine, also on edit.
    const tooLow = await request(app).patch(`/api/v1/labs/${lab.id}`).set(bearer(aslab.idToken)).send({ fineAmountIdr: 9999 });
    expect(tooLow.status).toBe(400);
    expect(tooLow.body.error.fieldErrors.fineAmountIdr).toBeDefined();

    const archived = await request(app).post(`/api/v1/labs/${lab.id}/archive`).set(bearer(aslab.idToken)).send({ reason: 'Ruang direnovasi' });
    expect(archived.status).toBe(200);
    expect(archived.body.data.archived).toBe(true);
    const audit = await db.collection('audit_logs').where('targetId', '==', lab.id).where('action', '==', 'lab.archive').get();
    expect(audit.size).toBe(1);

    const editArchived = await request(app).patch(`/api/v1/labs/${lab.id}`).set(bearer(aslab.idToken)).send({ radiusM: 80 });
    expect(editArchived.status).toBe(409);
    expect(editArchived.body.error.code).toBe('LAB_ARCHIVED');
  });

  it('denies a Praktikan and an Aslab of another course (403)', async () => {
    const praktikan = await registered('Fajar');
    expect((await request(app).post('/api/v1/labs').set(bearer(praktikan.idToken)).send(validLab(courseId))).status).toBe(403);
    expect((await request(app).post('/api/v1/labs').set(bearer(aslabOther.idToken)).send(validLab(courseId))).status).toBe(403);

    const lab = await createLab(aslab.idToken);
    expect((await request(app).patch(`/api/v1/labs/${lab.id}`).set(bearer(aslabOther.idToken)).send({ radiusM: 60 })).status).toBe(403);
    expect(
      (await request(app).post(`/api/v1/labs/${lab.id}/archive`).set(bearer(praktikan.idToken)).send({ reason: 'tidak berhak' })).status,
    ).toBe(403);
  });

  it('rejects a duplicate lab code, invalid policy values and code changes', async () => {
    const lab = await createLab(aslab.idToken);
    const dup = await request(app).post('/api/v1/labs').set(bearer(aslab.idToken)).send(validLab(courseId, lab.code));
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('LAB_CODE_TAKEN');

    const invalid = await request(app).post('/api/v1/labs').set(bearer(aslab.idToken)).send({ ...validLab(courseId), radiusM: 49, gracePeriodMin: 61 });
    expect(invalid.status).toBe(400);
    expect(Object.keys(invalid.body.error.fieldErrors).sort()).toEqual(['gracePeriodMin', 'radiusM']);

    expect((await request(app).patch(`/api/v1/labs/${lab.id}`).set(bearer(aslab.idToken)).send({ code: 'NEW' })).status).toBe(400);
  });
});

describe('single insert (Praktikan and Asprak)', () => {
  it('inserts a Praktikan once; repeat needs explicit update; other lab needs transfer', async () => {
    const lab1 = await createLab(aslab.idToken);
    const lab2 = await createLab(aslab.idToken);
    const student = await registered('Gita');
    const url = `/api/v1/labs/${lab1.id}/students`;

    const created = await request(app).post(url).set(bearer(aslab.idToken)).send({ nim: student.nim });
    expect(created.status).toBe(201);
    expect(created.body.data.membership.id).toBe(`${courseId}_${student.uid}`);

    const repeat = await request(app).post(url).set(bearer(aslab.idToken)).send({ nim: student.nim });
    expect(repeat.status).toBe(409);
    expect(repeat.body.error.code).toBe('ALREADY_EXISTS');

    const updated = await request(app).post(url).set(bearer(aslab.idToken)).send({ nim: student.nim, update: true });
    expect(updated.status).toBe(200);
    expect(updated.body.data.result).toBe('updated');

    const otherLab = await request(app).post(`/api/v1/labs/${lab2.id}/students`).set(bearer(aslab.idToken)).send({ nim: student.nim });
    expect(otherLab.status).toBe(409);
    expect(otherLab.body.error.code).toBe('CONFLICT_OTHER_LAB');

    const audits = await db.collection('audit_logs').where('targetId', '==', `${courseId}_${student.uid}`).where('action', '==', 'student.insert').get();
    expect(audits.size).toBe(1);
  });

  it('rejects unregistered NIMs, archived labs, out-of-scope callers', async () => {
    const lab = await createLab(aslab.idToken);
    const unknown = await request(app).post(`/api/v1/labs/${lab.id}/students`).set(bearer(aslab.idToken)).send({ nim: uniq('7') });
    expect(unknown.status).toBe(422);
    expect(unknown.body.error.code).toBe('ACCOUNT_NOT_FOUND');

    const student = await registered('Hana');
    expect((await request(app).post(`/api/v1/labs/${lab.id}/students`).set(bearer(aslabOther.idToken)).send({ nim: student.nim })).status).toBe(403);
    expect((await request(app).post(`/api/v1/labs/${lab.id}/assistants`).set(bearer(student.idToken)).send({ nim: student.nim })).status).toBe(403);

    await request(app).post(`/api/v1/labs/${lab.id}/archive`).set(bearer(aslab.idToken)).send({ reason: 'Ditutup' });
    const archived = await request(app).post(`/api/v1/labs/${lab.id}/students`).set(bearer(aslab.idToken)).send({ nim: student.nim });
    expect(archived.status).toBe(409);
    expect(archived.body.error.code).toBe('LAB_ARCHIVED');
  });

  it('two simultaneous identical inserts create exactly one membership', async () => {
    const lab = await createLab(aslab.idToken);
    const student = await registered('Indra');
    const send = () => request(app).post(`/api/v1/labs/${lab.id}/students`).set(bearer(aslab.idToken)).send({ nim: student.nim });
    const statuses = (await Promise.all([send(), send()])).map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    const docs = await db.collection('student_memberships').where('uid', '==', student.uid).get();
    expect(docs.size).toBe(1);
  });

  it('Asprak insert grants scoped assignment (audited) and enforces the role conflict both ways', async () => {
    const lab = await createLab(aslab.idToken);
    const asprak = await registered('Joko');
    const student = await registered('Kiki');

    const assigned = await request(app).post(`/api/v1/labs/${lab.id}/assistants`).set(bearer(aslab.idToken)).send({ nim: asprak.nim });
    expect(assigned.status).toBe(201);
    const assignment = await db.doc(`assistant_assignments/${lab.id}_${asprak.uid}`).get();
    expect(assignment.get('active')).toBe(true);
    expect(assignment.get('courseId')).toBe(courseId);
    const audits = await db.collection('audit_logs').where('targetId', '==', `${lab.id}_${asprak.uid}`).where('action', '==', 'assistant.assign').get();
    expect(audits.size).toBe(1);

    const asprakAsStudent = await request(app).post(`/api/v1/labs/${lab.id}/students`).set(bearer(aslab.idToken)).send({ nim: asprak.nim });
    expect(asprakAsStudent.status).toBe(409);
    expect(asprakAsStudent.body.error.code).toBe('ROLE_CONFLICT');

    await request(app).post(`/api/v1/labs/${lab.id}/students`).set(bearer(aslab.idToken)).send({ nim: student.nim });
    const studentAsAsprak = await request(app).post(`/api/v1/labs/${lab.id}/assistants`).set(bearer(aslab.idToken)).send({ nim: student.nim });
    expect(studentAsAsprak.status).toBe(409);
    expect(studentAsAsprak.body.error.code).toBe('ROLE_CONFLICT');
  });
});

describe('POST /memberships/:id/transfer', () => {
  async function studentInLab(labId: string) {
    const student = await registered('Lina');
    await request(app).post(`/api/v1/labs/${labId}/students`).set(bearer(aslab.idToken)).send({ nim: student.nim });
    return { student, membershipId: `${courseId}_${student.uid}` };
  }

  it('moves a Praktikan to another lab of the same course, audited, history untouched', async () => {
    const lab1 = await createLab(aslab.idToken);
    const lab2 = await createLab(aslab.idToken);
    const { membershipId } = await studentInLab(lab1.id);
    await db.doc(`attendance/S1_${membershipId}`).set({ labId: lab1.id, status: 'on_time' }); // history fixture

    const res = await request(app)
      .post(`/api/v1/memberships/${membershipId}/transfer`)
      .set(bearer(aslab.idToken))
      .send({ targetLabId: lab2.id, reason: 'Bentrok jadwal' });
    expect(res.status).toBe(200);
    expect((await db.doc(`student_memberships/${membershipId}`).get()).get('labId')).toBe(lab2.id);
    expect((await db.doc(`attendance/S1_${membershipId}`).get()).get('labId')).toBe(lab1.id);
    const audits = await db.collection('audit_logs').where('targetId', '==', membershipId).where('action', '==', 'membership.transfer').get();
    expect(audits.size).toBe(1);
    expect(audits.docs[0]?.get('reason')).toBe('Bentrok jadwal');
  });

  it('rejects same lab, another course, archived target and out-of-scope Aslab', async () => {
    const lab1 = await createLab(aslab.idToken);
    const archivedLab = await createLab(aslab.idToken);
    await request(app).post(`/api/v1/labs/${archivedLab.id}/archive`).set(bearer(aslab.idToken)).send({ reason: 'Ditutup' });
    const foreignLab = await createLab(aslabOther.idToken, otherCourseId);
    const { membershipId } = await studentInLab(lab1.id);
    const transfer = (token: string, targetLabId: string) =>
      request(app).post(`/api/v1/memberships/${membershipId}/transfer`).set(bearer(token)).send({ targetLabId, reason: 'Pindah lab' });

    expect((await transfer(aslab.idToken, lab1.id)).body.error.code).toBe('SAME_LAB');
    expect((await transfer(aslab.idToken, foreignLab.id)).body.error.code).toBe('DIFFERENT_COURSE');
    expect((await transfer(aslab.idToken, archivedLab.id)).body.error.code).toBe('LAB_ARCHIVED');
    expect((await transfer(aslabOther.idToken, foreignLab.id)).status).toBe(403);
  });

  it('is refused while a pending/approved leave exists for a future session in the old lab (A-007)', async () => {
    const lab1 = await createLab(aslab.idToken);
    const lab2 = await createLab(aslab.idToken);
    const { student, membershipId } = await studentInLab(lab1.id);
    const future = Timestamp.fromMillis(Date.now() + 86_400_000);
    const past = Timestamp.fromMillis(Date.now() - 86_400_000);
    await db.doc(`leave_requests/PAST_${student.uid}`).set({ uid: student.uid, labId: lab1.id, status: 'approved', sessionStartAt: past });
    const transfer = () =>
      request(app).post(`/api/v1/memberships/${membershipId}/transfer`).set(bearer(aslab.idToken)).send({ targetLabId: lab2.id, reason: 'Pindah lab' });

    await db.doc(`leave_requests/FUT_${student.uid}`).set({ uid: student.uid, labId: lab1.id, status: 'pending', sessionStartAt: future });
    const blocked = await transfer();
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('ACTIVE_LEAVE_IN_OLD_LAB');

    await db.doc(`leave_requests/FUT_${student.uid}`).update({ status: 'rejected' });
    expect((await transfer()).status).toBe(200);
  });
});

describe('POST /assignments/:id/transfer (LAB-004, D-037)', () => {
  const HOUR = 3_600_000;

  async function asprakInLab(labId: string) {
    const asprak = await registered('Rina Asprak');
    const res = await request(app).post(`/api/v1/labs/${labId}/assistants`).set(bearer(aslab.idToken)).send({ nim: asprak.nim });
    expect(res.status).toBe(201);
    return { asprak, assignmentId: `${labId}_${asprak.uid}` };
  }

  // A session fixture of the old lab listing the Asprak.
  async function sessionOf(labId: string, uid: string, startMs: number, extra: Record<string, unknown> = {}) {
    const id = uniq('S');
    await db.doc(`sessions/${id}`).set({
      courseId,
      labId,
      title: 'Praktikum',
      classLabel: 'A',
      pertemuan: 1,
      startAt: Timestamp.fromMillis(startMs),
      endAt: Timestamp.fromMillis(startMs + 2 * HOUR),
      localDate: '2026-12-07',
      assignedAsprakUids: [uid],
      status: 'scheduled',
      archived: false,
      firstOpenedAt: null,
      closedAt: null,
      policySnapshot: null,
      ...extra,
    });
    return id;
  }

  const transfer = (token: string, assignmentId: string, targetLabId: string) =>
    request(app).post(`/api/v1/assignments/${assignmentId}/transfer`).set(bearer(token)).send({ targetLabId, reason: 'Rotasi Asprak' });

  it('moves the assignment atomically, audited; access follows it; history and sessions unchanged', async () => {
    const lab1 = await createLab(aslab.idToken);
    const lab2 = await createLab(aslab.idToken);
    const { asprak, assignmentId } = await asprakInLab(lab1.id);
    const pastSession = await sessionOf(lab1.id, asprak.uid, Date.now() - 5 * HOUR, { status: 'closed' });
    await db.doc(`attendance/${pastSession}_X`).set({ sessionId: pastSession, labId: lab1.id, status: 'on_time' });

    const res = await transfer(aslab.idToken, assignmentId, lab2.id);
    expect(res.status).toBe(200);
    const newId = `${lab2.id}_${asprak.uid}`;
    expect(res.body.data).toMatchObject({ id: newId, labId: lab2.id, active: true });
    expect((await db.doc(`assistant_assignments/${assignmentId}`).get()).data()).toMatchObject({ active: false, transferredTo: lab2.id });
    expect((await db.doc(`assistant_assignments/${newId}`).get()).data()).toMatchObject({ active: true, transferredFrom: lab1.id, courseId });

    // History untouched (AC03): the old session and its records keep their lab and Asprak.
    const old = (await db.doc(`sessions/${pastSession}`).get()).data();
    expect(old).toMatchObject({ labId: lab1.id, assignedAsprakUids: [asprak.uid] });
    expect((await db.doc(`attendance/${pastSession}_X`).get()).get('labId')).toBe(lab1.id);
    const audits = await db.collection('audit_logs').where('targetId', '==', newId).where('action', '==', 'assistant.transfer').get();
    expect(audits.size).toBe(1);
    expect(audits.docs[0]?.get('details')).toMatchObject({ fromLabId: lab1.id, toLabId: lab2.id, uid: asprak.uid });

    // Future access follows the assignment (AC02).
    const oldLabSession = await sessionOf(lab1.id, 'someone-else', Date.now() + HOUR);
    expect((await request(app).post(`/api/v1/sessions/${oldLabSession}/open`).set(bearer(asprak.idToken)).send({})).status).toBe(403);
    const day = new Date(Date.now() + 2 * 86_400_000);
    const start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 1, 0)); // 08.00 WIB
    const created = await request(app)
      .post('/api/v1/sessions')
      .set(bearer(asprak.idToken))
      .send({ labId: lab2.id, title: 'Praktikum', classLabel: 'A', startAt: start.toISOString(), endAt: new Date(start.getTime() + HOUR).toISOString() });
    expect(created.status).toBe(201);
  });

  it('is blocked while the Asprak is listed on an unfinished session of the old lab', async () => {
    const lab1 = await createLab(aslab.idToken);
    const lab2 = await createLab(aslab.idToken);
    const { asprak, assignmentId } = await asprakInLab(lab1.id);
    await sessionOf(lab1.id, asprak.uid, Date.now() - 6 * HOUR); // ended: does not block
    await sessionOf(lab2.id, asprak.uid, Date.now() + HOUR); // another lab: does not block here

    const future = await sessionOf(lab1.id, asprak.uid, Date.now() + HOUR);
    const blocked = await transfer(aslab.idToken, assignmentId, lab2.id);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('ASPRAK_HAS_FUTURE_SESSIONS');

    await db.doc(`sessions/${future}`).update({ archived: true });
    const open = await sessionOf(lab1.id, asprak.uid, Date.now() - HOUR, { status: 'open' }); // running now
    expect((await transfer(aslab.idToken, assignmentId, lab2.id)).body.error.code).toBe('ASPRAK_HAS_FUTURE_SESSIONS');

    await db.doc(`sessions/${open}`).update({ endAt: Timestamp.fromMillis(Date.now() - 60_000), status: 'closed' });
    expect((await transfer(aslab.idToken, assignmentId, lab2.id)).status).toBe(200);
  });

  it('rejects same lab, already assigned, another course, archived target and out-of-scope Aslab', async () => {
    const lab1 = await createLab(aslab.idToken);
    const lab2 = await createLab(aslab.idToken);
    const archivedLab = await createLab(aslab.idToken);
    await request(app).post(`/api/v1/labs/${archivedLab.id}/archive`).set(bearer(aslab.idToken)).send({ reason: 'Ditutup' });
    const foreignLab = await createLab(aslabOther.idToken, otherCourseId);
    const { asprak, assignmentId } = await asprakInLab(lab1.id);
    await request(app).post(`/api/v1/labs/${lab2.id}/assistants`).set(bearer(aslab.idToken)).send({ nim: asprak.nim });

    expect((await transfer(aslab.idToken, assignmentId, lab1.id)).body.error.code).toBe('SAME_LAB');
    expect((await transfer(aslab.idToken, assignmentId, lab2.id)).body.error.code).toBe('ALREADY_ASSIGNED');
    expect((await transfer(aslab.idToken, assignmentId, foreignLab.id)).body.error.code).toBe('DIFFERENT_COURSE');
    expect((await transfer(aslab.idToken, assignmentId, archivedLab.id)).body.error.code).toBe('LAB_ARCHIVED');
    expect((await transfer(aslabOther.idToken, assignmentId, foreignLab.id)).status).toBe(403); // AC04
    expect((await transfer(asprak.idToken, assignmentId, lab2.id)).status).toBe(403);
    expect((await transfer(aslab.idToken, 'missing_assignment', lab2.id)).status).toBe(404);
  });
});
