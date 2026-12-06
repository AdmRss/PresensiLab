/*
 * Operator seed (D-001, A-014): creates one course and grants one Aslab (course_managers)
 * through the Admin SDK. There is no in-app way to become Aslab.
 *
 * Usage (from backend/):
 *   SEED_ASLAB_PASSWORD=... npm run seed -- --project <firebase-project-id> \
 *     --course-code IF-PBP --course-name "Pemrograman Berbasis Platform" \
 *     --aslab-email aslab@example.com --aslab-nim 0012345678 --aslab-name "Nama Aslab"
 *
 * The password is read from SEED_ASLAB_PASSWORD (never from the command line) and is only
 * needed when the Auth account does not exist yet. Safe to re-run.
 */
import { parseArgs } from 'node:util';

import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';

import { loadConfig } from '../src/lib/config';
import { getAdmin } from '../src/lib/firebaseAdmin';
import { codeSchema, nameSchema, nimSchema } from '../src/lib/normalize';
import { courseManagerId } from '../src/lib/scope';

const argsSchema = z.object({
  project: z.string().min(1),
  courseCode: codeSchema,
  courseName: z.string().trim().min(1).max(120),
  aslabEmail: z.email(),
  aslabNim: nimSchema,
  aslabName: nameSchema,
});

async function main() {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      'course-code': { type: 'string' },
      'course-name': { type: 'string' },
      'aslab-email': { type: 'string' },
      'aslab-nim': { type: 'string' },
      'aslab-name': { type: 'string' },
    },
  });
  const parsed = argsSchema.safeParse({
    project: values.project,
    courseCode: values['course-code'],
    courseName: values['course-name'],
    aslabEmail: values['aslab-email'],
    aslabNim: values['aslab-nim'],
    aslabName: values['aslab-name'],
  });
  if (!parsed.success) {
    throw new Error(`Invalid arguments: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')} (see header of scripts/seed.ts)`);
  }
  const args = parsed.data;

  const config = loadConfig();
  // Guard against seeding the wrong project: --project must match the configured one.
  if (config.FIREBASE_PROJECT_ID !== args.project) {
    throw new Error(`--project ${args.project} does not match FIREBASE_PROJECT_ID (${config.FIREBASE_PROJECT_ID ?? 'unset'})`);
  }
  const target = config.FIRESTORE_EMULATOR_HOST ? `emulator ${config.FIRESTORE_EMULATOR_HOST}` : 'REAL project';
  console.log(`Seeding ${target} "${args.project}"`);

  const { auth, db } = getAdmin(config);

  let uid: string;
  try {
    uid = (await auth.getUserByEmail(args.aslabEmail)).uid;
    console.log('Aslab Auth account exists; reusing it.');
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
    const password = process.env.SEED_ASLAB_PASSWORD;
    if (!password || password.length < 8) throw new Error('Set SEED_ASLAB_PASSWORD (min 8 characters) to create the Aslab account.', { cause: error });
    uid = (await auth.createUser({ email: args.aslabEmail, password, displayName: args.aslabName })).uid;
    console.log('Aslab Auth account created.');
  }

  const courseId = args.courseCode;
  await db.runTransaction(async (tx) => {
    const userRef = db.doc(`users/${uid}`);
    const nimRef = db.doc(`nim_index/${args.aslabNim}`);
    const [user, nimDoc] = await Promise.all([tx.get(userRef), tx.get(nimRef)]);
    if (user.exists && user.get('nim') !== args.aslabNim) throw new Error('This account already has a profile with another NIM.');
    if (nimDoc.exists && nimDoc.get('uid') !== uid) throw new Error('This NIM belongs to another account.');

    const now = FieldValue.serverTimestamp();
    if (!user.exists) {
      tx.create(userRef, { nim: args.aslabNim, name: args.aslabName, email: args.aslabEmail, createdAt: now, updatedAt: now });
      tx.set(nimRef, { uid, createdAt: now });
    }
    tx.set(db.doc(`courses/${courseId}`), { code: args.courseCode, name: args.courseName, archived: false, updatedAt: now }, { merge: true });
    tx.set(
      db.doc(`course_managers/${courseManagerId(courseId, uid)}`),
      { courseId, uid, active: true, seededAt: now },
      { merge: true },
    );
  });

  console.log(`Done: course ${courseId}, Aslab ${args.aslabEmail} (uid ${uid}).`);
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
