import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

import { adminForTests, appForTests, bearer, seedCourseWithAslab, signUp, uniq } from './helpers';

// IMP-001..004 against the Auth + Firestore emulators: staging, row edits, per-row commit,
// idempotent retries, partial failure, recheck and scope.

type User = Awaited<ReturnType<typeof signUp>> & { nim: string };

const app = appForTests();
const { db } = adminForTests();

let aslab: User;
let aslab2: User; // second Aslab of the same course (not the job owner)
let aslabOther: User; // Aslab of another course
let courseId: string;
let otherCourseId: string;

async function registered(name: string, nim = uniq('0')): Promise<User> {
  const user = { ...(await signUp()), nim };
  const res = await request(app).post('/api/v1/profiles/initialize').set(bearer(user.idToken)).send({ nim, name });
  expect(res.status).toBe(200);
  return user;
}

async function createLab(token: string, course: string, code = uniq('L')) {
  const res = await request(app)
    .post('/api/v1/labs')
    .set(bearer(token))
    .send({
      courseId: course,
      code,
      name: `Lab ${code}`,
      locationLabel: 'Gedung B',
      latitude: -6.973,
      longitude: 107.6305,
      radiusM: 50,
      gracePeriodMin: 10,
      fineAmountIdr: 10000,
    });
  expect(res.status).toBe(201);
  return res.body.data as { id: string; code: string };
}

const person = (nim: string, nama: string, email: string, kode_lab: string) => ({ nim, nama, email, kode_lab });
const rowsOf = (...fields: ReturnType<typeof person>[]) => fields.map((f, i) => ({ rowNumber: i + 1, fields: f }));

async function stage(type: 'students' | 'assistants' | 'labs', rows: unknown[], token = aslab.idToken, course = courseId) {
  return request(app).post('/api/v1/imports').set(bearer(token)).send({ type, courseId: course, filename: `${type}.csv`, rows });
}

type StagedRow = { id: string; validationStatus: string; errorCode: string | null; action: string; commitStatus: string };
const byRow = (rows: StagedRow[]) => Object.fromEntries(rows.map((r) => [r.id, r]));

const patch = (jobId: string, rowId: string, body: unknown, token = aslab.idToken) =>
  request(app).patch(`/api/v1/imports/${jobId}/rows/${rowId}`).set(bearer(token)).send(body as object);
const commit = (jobId: string, token = aslab.idToken) => request(app).post(`/api/v1/imports/${jobId}/commit`).set(bearer(token)).send({});
const recheck = (jobId: string) => request(app).post(`/api/v1/imports/${jobId}/recheck`).set(bearer(aslab.idToken)).send({});
const rowDoc = async (jobId: string, rowId: string) => (await db.doc(`import_jobs/${jobId}/rows/${rowId}`).get()).data();

beforeAll(async () => {
  aslab = await registered('Aslab Satu');
  aslab2 = await registered('Aslab Dua');
  aslabOther = await registered('Aslab Lain');
  courseId = await seedCourseWithAslab(aslab.uid);
  await db.doc(`course_managers/${courseId}_${aslab2.uid}`).set({ courseId, uid: aslab2.uid, active: true });
  otherCourseId = await seedCourseWithAslab(aslabOther.uid);
});

describe('Praktikan import: staging and review (IMP-002/003)', () => {
  it('stages a mixed file with every row state; nothing outside the job changes', async () => {
    const labA = await createLab(aslab.idToken, courseId);
    const labB = await createLab(aslab.idToken, courseId);
    const foreign = await createLab(aslabOther.idToken, otherCourseId);
    const ani = await registered('Ani Lestari');
    const budi = await registered('Budi Santoso');
    const cici = await registered('Cici');
    const dodi = await registered('Dodi');
    await request(app).post(`/api/v1/labs/${labB.id}/students`).set(bearer(aslab.idToken)).send({ nim: cici.nim });
    await request(app).post(`/api/v1/labs/${labA.id}/students`).set(bearer(aslab.idToken)).send({ nim: dodi.nim });
    const waitingNim = uniq('0');

    const res = await stage(
      'students',
      rowsOf(
        person(ani.nim, 'Ani Lestari', ani.email, labA.code.toLowerCase()), // 1 valid (code case-insensitive)
        person('', 'Tanpa NIM', '', labA.code), // 2 error NIM_EMPTY
        person(ani.nim, 'Ani lagi', ani.email, labA.code), // 3 duplicate of 1
        person(waitingNim, 'Belum Daftar', 'x@test.local', labA.code), // 4 waiting
        person(budi.nim, 'Budi Santoso', 'salah@test.local', labA.code), // 5 error EMAIL_MISMATCH
        person(cici.nim, 'Cici', '', labA.code), // 6 conflict_other_lab (in lab B)
        person(dodi.nim, 'Dodi', dodi.email, labA.code), // 7 already_exists
        person(budi.nim, 'Budi', '', foreign.code), // 8 lab of another course → LAB_NOT_FOUND
      ),
    );
    expect(res.status).toBe(201);
    const rows = byRow(res.body.data.rows);
    expect(rows['1']).toMatchObject({ validationStatus: 'valid', action: 'insert' });
    expect(rows['2']).toMatchObject({ validationStatus: 'error', errorCode: 'NIM_EMPTY', action: 'deny' });
    expect(rows['3']).toMatchObject({ validationStatus: 'duplicate_in_file', duplicateOf: 1, action: 'deny' });
    expect(rows['4']).toMatchObject({ validationStatus: 'waiting_registration', action: 'insert' });
    expect(rows['5']).toMatchObject({ validationStatus: 'error', errorCode: 'EMAIL_MISMATCH' });
    expect(rows['6']).toMatchObject({ validationStatus: 'conflict_other_lab', conflictLabId: labB.id, conflictMembershipId: `${courseId}_${cici.uid}` });
    expect(rows['7']).toMatchObject({ validationStatus: 'already_exists', action: 'deny' });
    expect(rows['8']).toMatchObject({ validationStatus: 'error', errorCode: 'LAB_NOT_FOUND' });

    const job = (await db.doc(`import_jobs/${res.body.data.job.id}`).get()).data();
    expect(job).toMatchObject({ ownerUid: aslab.uid, courseId, type: 'students', state: 'open' });
    expect(job?.counts).toMatchObject({ total: 8, valid: 1, error: 3, duplicate: 1, waiting: 1, conflict: 1, existing: 1 });
    expect((await db.doc(`student_memberships/${courseId}_${ani.uid}`).get()).exists).toBe(false);
  });

  it('PATCH reruns validation and only allows actions the state permits (IMP-002-AC02/03)', async () => {
    const lab = await createLab(aslab.idToken, courseId);
    const eka = await registered('Eka');
    const res = await stage('students', rowsOf(person('', 'Eka', eka.email, lab.code), person(eka.nim, 'Eka', '', lab.code)));
    const jobId = res.body.data.job.id as string;

    expect((await patch(jobId, '1', { action: 'insert' })).body.error.code).toBe('ACTION_NOT_ALLOWED');
    expect((await patch(jobId, '2', { action: 'update' })).body.error.code).toBe('ACTION_NOT_ALLOWED');
    expect((await patch(jobId, '1', { fields: { role: 'aslab' } })).status).toBe(400);
    expect((await patch(jobId, '1', { validationStatus: 'valid' })).status).toBe(400);

    // Fixing the NIM makes row 1 valid, which turns row 2 (same NIM, later) into its duplicate on the next check.
    const fixed = await patch(jobId, '1', { fields: { nim: eka.nim } });
    expect(fixed.status).toBe(200);
    expect(fixed.body.data).toMatchObject({ validationStatus: 'valid', action: 'insert', fields: { nim: eka.nim } });
    expect((await patch(jobId, '2', { action: 'deny' })).body.data.action).toBe('deny');
  });

  it('only the owner can change a job; other courses are out of scope', async () => {
    const lab = await createLab(aslab.idToken, courseId);
    const res = await stage('students', rowsOf(person(uniq('0'), 'X', '', lab.code)));
    const jobId = res.body.data.job.id as string;
    expect((await patch(jobId, '1', { action: 'deny' }, aslab2.idToken)).body.error.code).toBe('NOT_JOB_OWNER');
    expect((await commit(jobId, aslabOther.idToken)).status).toBe(403);
    expect((await stage('students', rowsOf(person(uniq('0'), 'X', '', lab.code)), aslabOther.idToken)).status).toBe(403);
    expect((await stage('students', [{ rowNumber: 1, fields: person('1', 'X', '', 'L'), validationStatus: 'valid' }])).status).toBe(400);
  });
});

describe('commit (IMP-004)', () => {
  it('saves accepted rows only, denies the rest, keeps waiting rows; repeat commit changes nothing', async () => {
    const lab = await createLab(aslab.idToken, courseId);
    const fina = await registered('Fina');
    const gina = await registered('Gina');
    const waitingNim = uniq('0');
    const res = await stage(
      'students',
      rowsOf(
        person(fina.nim, 'Fina', fina.email, lab.code),
        person(gina.nim, 'Gina', '', lab.code),
        person('', 'Error', '', lab.code),
        person(fina.nim, 'Fina dup', '', lab.code),
        person(waitingNim, 'Hana', '', lab.code),
      ),
    );
    const jobId = res.body.data.job.id as string;

    const first = await commit(jobId);
    expect(first.status).toBe(200);
    expect(first.body.data.summary).toEqual({ created: 2, updated: 0, failed: 0, waiting: 1, denied: 2 });
    expect(first.body.data.job.state).toBe('partial');
    for (const u of [fina, gina]) {
      const m = await db.doc(`student_memberships/${courseId}_${u.uid}`).get();
      expect(m.data()).toMatchObject({ labId: lab.id, active: true, nim: u.nim });
    }
    expect(await rowDoc(jobId, '1')).toMatchObject({ commitStatus: 'committed', result: 'created', targetId: `${courseId}_${fina.uid}` });
    expect(await rowDoc(jobId, '3')).toMatchObject({ commitStatus: 'denied' });
    expect(await rowDoc(jobId, '5')).toMatchObject({ commitStatus: 'pending', validationStatus: 'waiting_registration' });
    const audits = await db.collection('audit_logs').where('action', '==', 'import.commit').where('details.jobId', '==', jobId).get();
    expect(audits.size).toBe(2);

    // Retry (IMP-004-AC03): same outcome, no new writes or audits.
    const again = await commit(jobId);
    expect(again.body.data.summary).toEqual(first.body.data.summary);
    const auditsAgain = await db.collection('audit_logs').where('action', '==', 'import.commit').where('details.jobId', '==', jobId).get();
    expect(auditsAgain.size).toBe(2);
    expect((await patch(jobId, '1', { action: 'deny' })).body.error.code).toBe('ROW_CLOSED');
  });

  it('two simultaneous commits create each membership once', async () => {
    const lab = await createLab(aslab.idToken, courseId);
    const people = await Promise.all(['Indra', 'Joko', 'Kiki'].map((n) => registered(n)));
    const res = await stage('students', rowsOf(...people.map((p) => person(p.nim, '', '', lab.code))));
    const jobId = res.body.data.job.id as string;
    const [a, b] = await Promise.all([commit(jobId), commit(jobId)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const inserts = await db.collection('audit_logs').where('action', '==', 'student.insert').where('details.jobId', '==', jobId).get();
    expect(inserts.size).toBe(3);
    const job = (await db.doc(`import_jobs/${jobId}`).get()).data();
    expect(job?.counts).toMatchObject({ created: 3, failed: 0, pending: 0 });
    expect(job?.state).toBe('completed');
  });

  it('a row whose target changed after review fails; the others still commit (partial success)', async () => {
    const labA = await createLab(aslab.idToken, courseId);
    const labB = await createLab(aslab.idToken, courseId);
    const lina = await registered('Lina');
    const mira = await registered('Mira');
    const res = await stage('students', rowsOf(person(lina.nim, '', '', labA.code), person(mira.nim, '', '', labA.code)));
    const jobId = res.body.data.job.id as string;
    // Meanwhile Lina is added to lab B through single insert.
    await request(app).post(`/api/v1/labs/${labB.id}/students`).set(bearer(aslab.idToken)).send({ nim: lina.nim });

    const out = await commit(jobId);
    expect(out.body.data.summary).toMatchObject({ created: 1, failed: 1 });
    expect(await rowDoc(jobId, '1')).toMatchObject({
      commitStatus: 'failed',
      commitError: 'STATE_CHANGED',
      validationStatus: 'conflict_other_lab',
      action: 'deny',
    });
    expect((await db.doc(`student_memberships/${courseId}_${lina.uid}`).get()).get('labId')).toBe(labB.id);
    expect((await db.doc(`student_memberships/${courseId}_${mira.uid}`).get()).get('labId')).toBe(labA.id);

    // The Aslab denies the failed row; the job completes.
    expect((await patch(jobId, '1', { action: 'deny' })).status).toBe(200);
    expect((await commit(jobId)).body.data.job.state).toBe('completed');
  });

  it('existing records change only with an explicit Perbarui (IMP-004-AC04)', async () => {
    const lab = await createLab(aslab.idToken, courseId);
    const nina = await registered('Nina');
    await request(app).post(`/api/v1/labs/${lab.id}/students`).set(bearer(aslab.idToken)).send({ nim: nina.nim });
    const stageOne = async () => (await stage('students', rowsOf(person(nina.nim, '', '', lab.code)))).body.data.job.id as string;

    const kept = await stageOne();
    expect((await commit(kept)).body.data.summary).toMatchObject({ updated: 0, denied: 1 });

    const updatedJob = await stageOne();
    expect((await patch(updatedJob, '1', { action: 'update' })).body.data.action).toBe('update');
    expect((await commit(updatedJob)).body.data.summary).toMatchObject({ updated: 1 });
  });

  it('recheck turns a registered waiting row valid; it then commits and the job completes (IMP-004-AC02)', async () => {
    const lab = await createLab(aslab.idToken, courseId);
    const nim = uniq('0');
    const res = await stage('students', rowsOf(person(nim, 'Oki', '', lab.code)));
    const jobId = res.body.data.job.id as string;
    expect((await commit(jobId)).body.data.summary).toMatchObject({ waiting: 1, created: 0 });

    const oki = await registered('Oki', nim);
    const checked = await recheck(jobId);
    expect(checked.status).toBe(200);
    expect(checked.body.data.rows[0]).toMatchObject({ validationStatus: 'warning', warnings: ['EMAIL_EMPTY'], action: 'insert' });
    const done = await commit(jobId);
    expect(done.body.data.summary).toMatchObject({ created: 1, waiting: 0 });
    expect(done.body.data.job.state).toBe('completed');
    expect((await db.doc(`student_memberships/${courseId}_${oki.uid}`).get()).exists).toBe(true);
  });

  it('a denied waiting row completes the job without access (D-035)', async () => {
    const lab = await createLab(aslab.idToken, courseId);
    const res = await stage('students', rowsOf(person(uniq('0'), 'Putri', '', lab.code)));
    const jobId = res.body.data.job.id as string;
    expect((await patch(jobId, '1', { action: 'deny' })).status).toBe(200);
    const out = await commit(jobId);
    expect(out.body.data.summary).toMatchObject({ denied: 1, waiting: 0 });
    expect(out.body.data.job.state).toBe('completed');
  });
});

describe('Asprak import grants scoped assignment like single insert', () => {
  it('assigns registered rows; a Praktikan of the course is a role conflict', async () => {
    const lab = await createLab(aslab.idToken, courseId);
    const rudi = await registered('Rudi');
    const sari = await registered('Sari');
    await request(app).post(`/api/v1/labs/${lab.id}/students`).set(bearer(aslab.idToken)).send({ nim: sari.nim });
    const res = await stage('assistants', rowsOf(person(rudi.nim, 'Rudi', rudi.email, lab.code), person(sari.nim, 'Sari', '', lab.code)));
    const rows = byRow(res.body.data.rows);
    expect(rows['1']?.validationStatus).toBe('valid');
    expect(rows['2']).toMatchObject({ validationStatus: 'error', errorCode: 'ROLE_CONFLICT' });

    const out = await commit(res.body.data.job.id);
    expect(out.body.data.summary).toMatchObject({ created: 1, denied: 1 });
    const assignment = await db.doc(`assistant_assignments/${lab.id}_${rudi.uid}`).get();
    expect(assignment.data()).toMatchObject({ courseId, labId: lab.id, uid: rudi.uid, active: true, assignedBy: aslab.uid });
  });
});

describe('lab import', () => {
  const labRow = (code: string, over: Record<string, string> = {}) => ({
    kode_mk: courseId,
    kode_lab: code,
    nama_lab: `Lab ${code}`,
    lokasi: 'Gedung C',
    latitude: '-6,9744',
    longitude: '107.6322',
    radius_m: '60',
    grace_period_min: '10',
    fine_amount_idr: '10.000',
    ...over,
  });

  it('creates labs with their code index once, updates only with Perbarui, and flags scope errors', async () => {
    const existing = await createLab(aslab.idToken, courseId);
    const foreign = await createLab(aslabOther.idToken, otherCourseId);
    const newCode = uniq('N');
    const res = await stage('labs', [
      { rowNumber: 1, fields: labRow(newCode) },
      { rowNumber: 2, fields: labRow(existing.code, { nama_lab: 'Lab Diperbarui' }) },
      { rowNumber: 3, fields: labRow(foreign.code) },
      { rowNumber: 4, fields: labRow(uniq('M'), { kode_mk: otherCourseId }) },
      { rowNumber: 5, fields: labRow(uniq('R'), { radius_m: '20' }) },
      { rowNumber: 6, fields: labRow(newCode, { nama_lab: 'Lab Lain' }) },
    ]);
    const rows = byRow(res.body.data.rows);
    expect(rows['1']?.validationStatus).toBe('valid');
    expect(rows['2']?.validationStatus).toBe('already_exists');
    expect(rows['3']?.errorCode).toBe('CODE_TAKEN');
    expect(rows['4']?.errorCode).toBe('COURSE_MISMATCH');
    expect(rows['5']?.errorCode).toBe('RADIUS_INVALID');
    expect(rows['6']?.validationStatus).toBe('duplicate_in_file');

    const jobId = res.body.data.job.id as string;
    await patch(jobId, '2', { action: 'update' });
    const out = await commit(jobId);
    expect(out.body.data.summary).toMatchObject({ created: 1, updated: 1, denied: 4 });

    const index = await db.doc(`lab_code_index/${newCode}`).get();
    const created = await db.doc(`labs/${index.get('labId')}`).get();
    expect(created.data()).toMatchObject({ courseId, code: newCode, latitude: -6.9744, radiusM: 60, fineAmountIdr: 10000, archived: false });
    expect((await db.doc(`labs/${existing.id}`).get()).get('name')).toBe('Lab Diperbarui');
    expect((await db.collection('labs').where('code', '==', newCode).get()).size).toBe(1);

    // Re-importing the same code later is already_exists, never a second lab.
    const again = await stage('labs', [{ rowNumber: 1, fields: labRow(newCode) }]);
    expect(again.body.data.rows[0].validationStatus).toBe('already_exists');
  });
});
