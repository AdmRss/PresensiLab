import { randomUUID } from 'node:crypto';

import { FieldValue } from 'firebase-admin/firestore';

import { createApp } from '../../src/app';
import type { AppDeps } from '../../src/lib/deps';
import { loadConfig } from '../../src/lib/config';
import { getAdmin } from '../../src/lib/firebaseAdmin';

export const PROJECT_ID = 'demo-presensilab';

// Refuse to run anywhere but the local emulators (never against a real project).
export function assertEmulator() {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Emulator tests must run via `npm run test:emulator`.');
  }
}

export function adminForTests() {
  assertEmulator();
  return getAdmin(loadConfig({ ...process.env, FIREBASE_PROJECT_ID: PROJECT_ID, NODE_ENV: 'test' }));
}

export function appForTests(overrides: Partial<AppDeps> = {}) {
  const admin = adminForTests();
  // No real adapter is ever built in tests: AI and payments are absent unless a test injects
  // its own test-only double; background work runs inline-but-detached like production.
  return createApp({
    db: () => admin.db,
    auth: () => admin.auth,
    analyzer: () => null,
    payments: () => null,
    push: () => null,
    publicBaseUrl: null,
    ...overrides,
  });
}

// A clock the test moves explicitly (server time decides lateness and freshness).
export function testClock(start: Date) {
  let current = new Date(start);
  return {
    now: () => new Date(current),
    set: (at: Date) => {
      current = new Date(at);
    },
  };
}

export const uniq = (prefix: string) => `${prefix}${randomUUID().replace(/-/g, '').slice(0, 10)}`.toUpperCase();

// Creates an Auth-emulator user and returns a real (emulator-issued) ID token.
export async function signUp(): Promise<{ uid: string; idToken: string; email: string }> {
  const email = `${randomUUID()}@test.local`;
  const res = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'rahasia123', returnSecureToken: true }) },
  );
  const body = (await res.json()) as { localId: string; idToken: string };
  return { uid: body.localId, idToken: body.idToken, email };
}

// Operator-style setup through the Admin SDK (what scripts/seed.ts does).
export async function seedCourseWithAslab(aslabUid: string) {
  const { db } = adminForTests();
  const courseId = uniq('C-');
  await db.doc(`courses/${courseId}`).set({ code: courseId, name: `Course ${courseId}`, archived: false });
  await db.doc(`course_managers/${courseId}_${aslabUid}`).set({ courseId, uid: aslabUid, active: true, seededAt: FieldValue.serverTimestamp() });
  return courseId;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
