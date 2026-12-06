import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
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
    // Sessions slice: Asprak 'asprak' runs lab1; 'asprak2' runs lab2 (same course).
    await setDoc(doc(db, 'labs/lab2'), { courseId: C1, code: 'C3', name: 'Lab C3', archived: false });
    await setDoc(doc(db, 'assistant_assignments/lab2_asprak2'), { courseId: C1, labId: 'lab2', uid: 'asprak2', active: true, name: 'Dodi', nim: '004' });
    await setDoc(doc(db, 'assistant_assignments/lab1_formerasprak'), { courseId: C1, labId: 'lab1', uid: 'formerasprak', active: false, name: 'Eko', nim: '005' });
    await setDoc(doc(db, 'sessions/s1'), { courseId: C1, labId: 'lab1', title: 'P1', status: 'open', archived: false, localDate: '2030-03-04' });
    const record = (uid: string, extra: Record<string, unknown> = {}) => ({ sessionId: 's1', courseId: C1, labId: 'lab1', uid, ...extra });
    await setDoc(doc(db, 'attendance/s1_praktikan'), record('praktikan', { status: 'on_time' }));
    await setDoc(doc(db, 'attendance/s1_other'), record('other', { status: 'late', fineId: 's1_other' }));
    await setDoc(doc(db, 'fines/s1_other'), record('other', { amountIdr: 5000, status: 'unpaid', attendanceId: 's1_other' }));
    await setDoc(doc(db, 'leave_requests/s1_praktikan'), record('praktikan', { status: 'withdrawn', reason: 'Sakit' }));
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

describe('backend-only collections', () => {
  it.each(['nim_index/001', 'lab_code_index/B2', 'audit_logs/a1', 'leave_requests/s1_praktikan'])('%s is not readable, even by an Aslab', (path) =>
    assertFails(getDoc(doc(as('aslab'), path))),
  );
});
