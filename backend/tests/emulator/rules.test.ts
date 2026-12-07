import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, Timestamp, where } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';

import { assertEmulator, PROJECT_ID } from './helpers';

// Firestore Rules: each client read the auth + lab screens use is allowed for its owner/scope
// and denied otherwise. Every client write is denied.

let env: RulesTestEnvironment;

const C1 = 'IF-PBP';
const C2 = 'IF-OTHER';

beforeAll(async () => {
  assertEmulator();
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(resolve(__dirname, '../../../firestore.rules'), 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/praktikan'), { nim: '001', name: 'Ani', email: 'a@x' });
    await setDoc(doc(db, 'users/other'), { nim: '002', name: 'Budi', email: 'b@x' });
    await setDoc(doc(db, `courses/${C1}`), { code: C1, name: 'PBP', archived: false });
    await setDoc(doc(db, `course_managers/${C1}_aslab`), { courseId: C1, uid: 'aslab', active: true });
    await setDoc(doc(db, `course_managers/${C2}_aslab2`), { courseId: C2, uid: 'aslab2', active: true });
    await setDoc(doc(db, `course_managers/${C1}_formeraslab`), { courseId: C1, uid: 'formeraslab', active: false });
    await setDoc(doc(db, 'labs/lab1'), { courseId: C1, code: 'B2', name: 'Lab B2', archived: false });
    await setDoc(doc(db, `student_memberships/${C1}_praktikan`), { courseId: C1, labId: 'lab1', uid: 'praktikan', active: true, name: 'Ani', nim: '001' });
    await setDoc(doc(db, `student_memberships/${C1}_other`), { courseId: C1, labId: 'lab1', uid: 'other', active: true, name: 'Budi', nim: '002' });
    await setDoc(doc(db, `assistant_assignments/lab1_asprak`), { courseId: C1, labId: 'lab1', uid: 'asprak', active: true, name: 'Citra', nim: '003' });
    await setDoc(doc(db, 'nim_index/001'), { uid: 'praktikan' });
    await setDoc(doc(db, 'lab_code_index/B2'), { labId: 'lab1' });
    await setDoc(doc(db, 'audit_logs/a1'), { action: 'assistant.assign' });
    await setDoc(doc(db, 'device_tokens/tokenOfPraktikan_0123456789'), { uid: 'praktikan', platform: 'android' });
    // Sessions slice: Asprak 'asprak' runs lab1; 'asprak2' runs lab2 (same course).
    await setDoc(doc(db, 'labs/lab2'), { courseId: C1, code: 'C3', name: 'Lab C3', archived: false });
    await setDoc(doc(db, 'assistant_assignments/lab2_asprak2'), { courseId: C1, labId: 'lab2', uid: 'asprak2', active: true, name: 'Dodi', nim: '004' });
    await setDoc(doc(db, 'assistant_assignments/lab1_formerasprak'), { courseId: C1, labId: 'lab1', uid: 'formerasprak', active: false, name: 'Eko', nim: '005' });
    // LAB-004: an Asprak transferred from lab1 to lab2 (old assignment ended, new one active).
    await setDoc(doc(db, 'assistant_assignments/lab1_movedasprak'), { courseId: C1, labId: 'lab1', uid: 'movedasprak', active: false, transferredTo: 'lab2', name: 'Sari', nim: '006' });
    await setDoc(doc(db, 'assistant_assignments/lab2_movedasprak'), { courseId: C1, labId: 'lab2', uid: 'movedasprak', active: true, transferredFrom: 'lab1', name: 'Sari', nim: '006' });
    await setDoc(doc(db, 'sessions/s1'), { courseId: C1, labId: 'lab1', title: 'P1', status: 'open', archived: false, localDate: '2030-03-04' });
    const record = (uid: string, extra: Record<string, unknown> = {}) => ({ sessionId: 's1', courseId: C1, labId: 'lab1', uid, ...extra });
    await setDoc(doc(db, 'attendance/s1_praktikan'), record('praktikan', { status: 'on_time' }));
    await setDoc(doc(db, 'attendance/s1_other'), record('other', { status: 'late', fineId: 's1_other' }));
    await setDoc(doc(db, 'fines/s1_other'), record('other', { amountIdr: 5000, status: 'unpaid', attendanceId: 's1_other' }));
    await setDoc(doc(db, 'leave_requests/s1_praktikan'), record('praktikan', { status: 'withdrawn', reason: 'Sakit' }));
    await setDoc(doc(db, 'leave_requests/s1_other'), record('other', { status: 'pending', reason: 'Acara keluarga', aiStatus: 'completed' }));
    await setDoc(doc(db, 'fines/s1_paid'), record('paid', { amountIdr: 5000, status: 'paid', name: 'Fajar', nim: '006' }));
    await setDoc(doc(db, 'payments/PLORDER1'), { fineId: 's1_other', uid: 'other', courseId: C1, labId: 'lab1', amountIdr: 5000, state: 'pending' });
    // Imports slice: one staged job of the Aslab of C1.
    await setDoc(doc(db, 'import_jobs/job1'), { ownerUid: 'aslab', courseId: C1, type: 'students', filename: 'p.csv', state: 'open' });
    await setDoc(doc(db, 'import_jobs/job1/rows/1'), { courseId: C1, rowNumber: 1, fields: { nim: '001' }, validationStatus: 'valid' });
  });
});

afterAll(async () => {
  await env?.cleanup();
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const aslabMemberQuery = (db: ReturnType<typeof as>, coll: string, courseId: string) =>
  query(collection(db, coll), where('courseId', '==', courseId), where('labId', '==', 'lab1'), where('active', '==', true));

describe('users', () => {
  it('owner can read own profile', () => assertSucceeds(getDoc(doc(as('praktikan'), 'users/praktikan'))));
  it("cannot read another user's profile", () => assertFails(getDoc(doc(as('praktikan'), 'users/other'))));
  it('cannot list users', () => assertFails(getDocs(collection(as('aslab'), 'users'))));
  it('cannot write own profile', () => assertFails(setDoc(doc(as('praktikan'), 'users/praktikan'), { nim: '999', name: 'X' })));
  it('anonymous cannot read', () => assertFails(getDoc(doc(anon(), 'users/praktikan'))));
});

describe('courses and labs', () => {
  it('signed-in user can read a course', () => assertSucceeds(getDoc(doc(as('praktikan'), `courses/${C1}`))));
  it('signed-in user can list labs of a course', () =>
    assertSucceeds(getDocs(query(collection(as('praktikan'), 'labs'), where('courseId', '==', C1)))));
  it('anonymous cannot read labs', () => assertFails(getDocs(collection(anon(), 'labs'))));
  it('Aslab cannot write a lab directly', () =>
    assertFails(setDoc(doc(as('aslab'), 'labs/lab2'), { courseId: C1, code: 'X', name: 'X', archived: false })));
  it('Aslab cannot delete a lab directly', () => assertFails(deleteDoc(doc(as('aslab'), 'labs/lab1'))));
});

describe('course_managers (my scopes)', () => {
  it('user can query own active scopes', () =>
    assertSucceeds(getDocs(query(collection(as('aslab'), 'course_managers'), where('uid', '==', 'aslab'), where('active', '==', true)))));
  it("cannot query someone else's scopes", () =>
    assertFails(getDocs(query(collection(as('praktikan'), 'course_managers'), where('uid', '==', 'aslab')))));
  it('cannot list all managers', () => assertFails(getDocs(collection(as('aslab'), 'course_managers'))));
  it('cannot grant itself Aslab scope', () =>
    assertFails(setDoc(doc(as('praktikan'), `course_managers/${C1}_praktikan`), { courseId: C1, uid: 'praktikan', active: true })));
});

describe.each(['student_memberships', 'assistant_assignments'])('%s', (coll) => {
  const ownerUid = coll === 'student_memberships' ? 'praktikan' : 'asprak';

  it('owner can query own documents', () =>
    assertSucceeds(getDocs(query(collection(as(ownerUid), coll), where('uid', '==', ownerUid), where('active', '==', true)))));
  it('Aslab of the course can list a lab', () => assertSucceeds(getDocs(aslabMemberQuery(as('aslab'), coll, C1))));
  it('Aslab of another course cannot list it', () => assertFails(getDocs(aslabMemberQuery(as('aslab2'), coll, C1))));
  it('inactive (revoked) Aslab cannot list it', () => assertFails(getDocs(aslabMemberQuery(as('formeraslab'), coll, C1))));
  it('Aslab query without a courseId filter is denied (rules are not filters)', () =>
    assertFails(getDocs(query(collection(as('aslab'), coll), where('labId', '==', 'lab1')))));
  it('another Praktikan cannot list the lab', () => assertFails(getDocs(aslabMemberQuery(as('other'), coll, C1))));
  it('nobody can write directly, not even the Aslab', () =>
    assertFails(setDoc(doc(as('aslab'), `${coll}/${C1}_new`), { courseId: C1, labId: 'lab1', uid: 'new', active: true })));
});

describe('sessions', () => {
  it('any signed-in user can list a lab\'s sessions', () =>
    assertSucceeds(getDocs(query(collection(as('other'), 'sessions'), where('labId', '==', 'lab1'), where('archived', '==', false)))));
  it('anonymous cannot read sessions', () => assertFails(getDoc(doc(anon(), 'sessions/s1'))));
  it('nobody can open a session by writing it, not even its Asprak', () =>
    assertFails(setDoc(doc(as('asprak'), 'sessions/s1'), { status: 'closed' }, { merge: true })));
});

describe('student_memberships (Asprak roster)', () => {
  const roster = (uid: string, labId: string) =>
    getDocs(query(collection(as(uid), 'student_memberships'), where('labId', '==', labId), where('active', '==', true)));
  it('the Asprak of the lab can list its members', () => assertSucceeds(roster('asprak', 'lab1')));
  it('an Asprak of another lab cannot', () => assertFails(roster('asprak2', 'lab1')));
  it('a revoked Asprak cannot', () => assertFails(roster('formerasprak', 'lab1')));
  it('a transferred Asprak reads the new lab only (LAB-004)', async () => {
    await assertFails(roster('movedasprak', 'lab1'));
    await assertSucceeds(roster('movedasprak', 'lab2'));
  });
});

describe('attendance', () => {
  const bySession = (uid: string, labId: string) =>
    getDocs(query(collection(as(uid), 'attendance'), where('sessionId', '==', 's1'), where('labId', '==', labId)));
  it('a Praktikan can list own attendance', () =>
    assertSucceeds(getDocs(query(collection(as('praktikan'), 'attendance'), where('uid', '==', 'praktikan')))));
  it("cannot list another Praktikan's attendance", () =>
    assertFails(getDocs(query(collection(as('praktikan'), 'attendance'), where('uid', '==', 'other')))));
  it('can get own record by ID, even before it exists', async () => {
    await assertSucceeds(getDoc(doc(as('praktikan'), 'attendance/s1_praktikan')));
    await assertSucceeds(getDoc(doc(as('praktikan'), 'attendance/s9_praktikan')));
  });
  it("cannot get another Praktikan's record by ID", () => assertFails(getDoc(doc(as('praktikan'), 'attendance/s1_other'))));
  it('the Asprak of the lab can list the session roster', () => assertSucceeds(bySession('asprak', 'lab1')));
  it('an Asprak of another lab cannot', () => assertFails(bySession('asprak2', 'lab1')));
  it('an Asprak query without a labId filter is denied (rules are not filters)', () =>
    assertFails(getDocs(query(collection(as('asprak'), 'attendance'), where('sessionId', '==', 's1')))));
  it('the Aslab of the course can list it read-only (ATT-005)', () =>
    assertSucceeds(getDocs(query(collection(as('aslab'), 'attendance'), where('courseId', '==', C1), where('sessionId', '==', 's1')))));
  it('an Aslab of another course cannot', () =>
    assertFails(getDocs(query(collection(as('aslab2'), 'attendance'), where('courseId', '==', C1), where('sessionId', '==', 's1')))));
  it('nobody can write attendance directly (ATT-002-AC04)', async () => {
    await assertFails(setDoc(doc(as('praktikan'), 'attendance/s1_praktikan'), { status: 'late' }, { merge: true }));
    await assertFails(setDoc(doc(as('other'), 'attendance/s2_other'), { sessionId: 's2', uid: 'other', status: 'on_time' }));
    await assertFails(setDoc(doc(as('aslab'), 'attendance/s1_other'), { status: 'on_time' }, { merge: true }));
  });
});

describe('fines', () => {
  it('the owner can list and get own fines', async () => {
    await assertSucceeds(getDocs(query(collection(as('other'), 'fines'), where('uid', '==', 'other'))));
    await assertSucceeds(getDoc(doc(as('other'), 'fines/s1_other')));
  });
  it('another Praktikan cannot (FIN-002-AC02)', async () => {
    await assertFails(getDoc(doc(as('praktikan'), 'fines/s1_other')));
    await assertFails(getDocs(query(collection(as('praktikan'), 'fines'), where('uid', '==', 'other'))));
  });
  it('the Asprak cannot read fines', () => assertFails(getDoc(doc(as('asprak'), 'fines/s1_other'))));
  it('the Aslab of the course can list them', () =>
    assertSucceeds(getDocs(query(collection(as('aslab'), 'fines'), where('courseId', '==', C1)))));
  it('the owner cannot mark a fine paid', () =>
    assertFails(setDoc(doc(as('other'), 'fines/s1_other'), { status: 'paid' }, { merge: true })));
});

describe('leave_requests', () => {
  const queue = (uid: string, labId: string) =>
    getDocs(query(collection(as(uid), 'leave_requests'), where('labId', '==', labId), where('status', '==', 'pending')));
  it('the owner can list own requests and get one by ID, even before it exists', async () => {
    await assertSucceeds(getDocs(query(collection(as('other'), 'leave_requests'), where('uid', '==', 'other'))));
    await assertSucceeds(getDoc(doc(as('other'), 'leave_requests/s1_other')));
    await assertSucceeds(getDoc(doc(as('other'), 'leave_requests/s9_other')));
  });
  it("another Praktikan cannot read someone else's request", async () => {
    await assertFails(getDoc(doc(as('praktikan'), 'leave_requests/s1_other')));
    await assertFails(getDocs(query(collection(as('praktikan'), 'leave_requests'), where('uid', '==', 'other'))));
  });
  it('the Asprak of the lab can list the pending queue', () => assertSucceeds(queue('asprak', 'lab1')));
  it('an Asprak of another lab or a revoked Asprak cannot', async () => {
    await assertFails(queue('asprak2', 'lab1'));
    await assertFails(queue('formerasprak', 'lab1'));
  });
  it('an Asprak query without a labId filter is denied', () =>
    assertFails(getDocs(query(collection(as('asprak'), 'leave_requests'), where('status', '==', 'pending')))));
  it('the Aslab cannot read leave requests (reasons stay with the Asprak)', async () => {
    await assertFails(getDoc(doc(as('aslab'), 'leave_requests/s1_other')));
    await assertFails(getDocs(query(collection(as('aslab'), 'leave_requests'), where('courseId', '==', C1))));
  });
  it('nobody can submit or decide by writing directly', async () => {
    await assertFails(setDoc(doc(as('praktikan'), 'leave_requests/s2_praktikan'), { uid: 'praktikan', reason: 'x', status: 'pending' }));
    await assertFails(setDoc(doc(as('asprak'), 'leave_requests/s1_other'), { status: 'approved' }, { merge: true }));
  });
});

describe('payments', () => {
  it('the owner can list and get own attempts', async () => {
    await assertSucceeds(getDocs(query(collection(as('other'), 'payments'), where('uid', '==', 'other'))));
    await assertSucceeds(getDoc(doc(as('other'), 'payments/PLORDER1')));
  });
  it('nobody else can, not even the Aslab of the course', async () => {
    await assertFails(getDoc(doc(as('praktikan'), 'payments/PLORDER1')));
    await assertFails(getDoc(doc(as('aslab'), 'payments/PLORDER1')));
    await assertFails(getDocs(query(collection(as('aslab'), 'payments'), where('courseId', '==', C1))));
  });
  it('the owner cannot mark an attempt successful', () =>
    assertFails(setDoc(doc(as('other'), 'payments/PLORDER1'), { state: 'success' }, { merge: true })));
});

describe('Aslab Keuangan (paid fines)', () => {
  it('the Aslab of the course lists paid fines with name snapshots (no join)', () =>
    assertSucceeds(getDocs(query(collection(as('aslab'), 'fines'), where('courseId', '==', C1), where('status', '==', 'paid')))));
  it('an Aslab of another course cannot', () =>
    assertFails(getDocs(query(collection(as('aslab2'), 'fines'), where('courseId', '==', C1), where('status', '==', 'paid')))));
});

describe('backend-only collections', () => {
  it.each(['nim_index/001', 'lab_code_index/B2', 'audit_logs/a1', 'device_tokens/tokenOfPraktikan_0123456789'])(
    '%s is not readable, even by an Aslab',
    (path) => assertFails(getDoc(doc(as('aslab'), path))),
  );
});

describe('device tokens (NOT-003: only through PUT/DELETE /devices/token)', () => {
  const tokenPath = 'device_tokens/tokenOfPraktikan_0123456789';
  it('the owner cannot read, list, write or delete their own token', async () => {
    await assertFails(getDoc(doc(as('praktikan'), tokenPath)));
    await assertFails(getDocs(query(collection(as('praktikan'), 'device_tokens'), where('uid', '==', 'praktikan'))));
    await assertFails(setDoc(doc(as('praktikan'), 'device_tokens/newTokenOfPraktikan_0123'), { uid: 'praktikan', platform: 'android' }));
    await assertFails(deleteDoc(doc(as('praktikan'), tokenPath)));
  });
  it('another user cannot take the token over by writing it', () =>
    assertFails(setDoc(doc(as('other'), tokenPath), { uid: 'other', platform: 'android' })));
});

describe('import jobs (IMP-002 review list)', () => {
  const jobs = (uid: string, courseId = C1) => getDocs(query(collection(as(uid), 'import_jobs'), where('courseId', '==', courseId)));
  const rows = (uid: string, courseId = C1) =>
    getDocs(query(collection(as(uid), 'import_jobs/job1/rows'), where('courseId', '==', courseId)));

  it('the Aslab of the course lists jobs and the rows of a job', async () => {
    await assertSucceeds(jobs('aslab'));
    await assertSucceeds(rows('aslab'));
    await assertSucceeds(getDoc(doc(as('aslab'), 'import_jobs/job1')));
  });
  it('the Aslab of another course, a revoked Aslab, an Asprak and a Praktikan cannot', async () => {
    await assertFails(jobs('aslab2'));
    await assertFails(rows('aslab2'));
    await assertFails(getDoc(doc(as('formeraslab'), 'import_jobs/job1')));
    await assertFails(rows('asprak'));
    await assertFails(getDoc(doc(as('praktikan'), 'import_jobs/job1/rows/1')));
  });
  it('a row query without the courseId filter is denied', () => assertFails(getDocs(collection(as('aslab'), 'import_jobs/job1/rows'))));
  it('nobody writes staging directly, not even the owner', async () => {
    await assertFails(setDoc(doc(as('aslab'), 'import_jobs/job1/rows/1'), { courseId: C1, validationStatus: 'valid', commitStatus: 'committed' }));
    await assertFails(setDoc(doc(as('aslab'), 'import_jobs/job2'), { ownerUid: 'aslab', courseId: C1 }));
  });
});

describe('Aslab dashboard (DASH-001/002, date-bounded scoped queries)', () => {
  const from = Timestamp.fromDate(new Date('2030-03-03T17:00:00Z'));
  const to = Timestamp.fromDate(new Date('2030-03-10T17:00:00Z'));
  const ranged = (uid: string, coll: string, field: string) =>
    getDocs(query(collection(as(uid), coll), where('courseId', '==', C1), where(field, '>=', from), where(field, '<', to)));

  it('the Aslab of the course reads sessions, attendance and paid fines of a period', async () => {
    await assertSucceeds(ranged('aslab', 'sessions', 'startAt'));
    await assertSucceeds(ranged('aslab', 'attendance', 'sessionStartAt'));
    await assertSucceeds(ranged('aslab', 'fines', 'paidAt'));
  });
  it('an Aslab of another course cannot read attendance or fines of this course', async () => {
    await assertFails(ranged('aslab2', 'attendance', 'sessionStartAt'));
    await assertFails(ranged('aslab2', 'fines', 'paidAt'));
  });
});
