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

describe('backend-only collections', () => {
  it.each(['nim_index/001', 'lab_code_index/B2', 'audit_logs/a1'])('%s is not readable, even by an Aslab', (path) =>
    assertFails(getDoc(doc(as('aslab'), path))),
  );
});
