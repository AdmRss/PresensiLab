/*
 * Demo data seeder (slice 13). Creates fictional demo accounts, labs, memberships and two
 * sessions per lab in course MIK1624502, through the same service functions the API uses, so
 * every business rule applies. Add-only and idempotent: existing demo records are reused,
 * nothing is deleted, and non-demo data is never modified.
 *
 * Usage (from backend/):
 *   npm run seed:demo -- --project <firebase-project-id> [--start-in 15] [--out <file>]
 *   npm run seed:demo -- --project demo-presensilab --emulator      (Firebase emulators)
 *
 * Reads SEED_DEMO_PASSWORD (shared password for new demo accounts) and SEED_EMAIL_BASE (the
 * Gmail address used for plus-addressing) from the environment / backend/.env. The password
 * is never printed or written anywhere. Labs come from scripts/demo-labs.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { FieldValue, type Firestore } from 'firebase-admin/firestore';

import { systemClock } from '../src/lib/clock';
import { loadConfig } from '../src/lib/config';
import { AppError } from '../src/lib/errors';
import { getAdmin } from '../src/lib/firebaseAdmin';
import { courseManagerId } from '../src/lib/scope';
import type { Actor } from '../src/middleware/auth';
import { labCodeIndexRef, labRef } from '../src/modules/labs/repository';
import { createLabSchema } from '../src/modules/labs/schemas';
import { createLab } from '../src/modules/labs/service';
import { assistantAssignmentRef } from '../src/modules/memberships/repository';
import { insertAssistant, insertStudent } from '../src/modules/memberships/service';
import { userRef } from '../src/modules/profiles/repository';
import { initializeProfileSchema } from '../src/modules/profiles/schemas';
import { initializeProfile } from '../src/modules/profiles/service';
import { sessionsOfLabOnDay } from '../src/modules/sessions/repository';
import { createSessionSchema } from '../src/modules/sessions/schemas';
import { createSession } from '../src/modules/sessions/service';
import {
  accountTable,
  COURSE_ID,
  COURSE_NAME,
  DEFAULT_START_IN_MIN,
  DEMO_CLASS_LABEL,
  DEMO_FINE_IDR,
  DEMO_RADIUS_M,
  DEMO_SESSION_TITLE,
  demoPeople,
  formatWib,
  guardTarget,
  parseDemoLabs,
  plusAddress,
  renderTable,
  ROLE_LABEL,
  todayWindow,
  tomorrowWindow,
  TODAY_PERTEMUAN,
  TOMORROW_PERTEMUAN,
  wibDate,
  type AccountRow,
  type DemoLab,
  type DemoPerson,
  type Window,
} from './demoData';

type Outcome = 'created' | 'reused' | 'conflict' | 'skipped';
const tally: Record<string, Record<Outcome, number>> = {};
const notes: string[] = [];
function count(kind: string, outcome: Outcome, note?: string) {
  tally[kind] ??= { created: 0, reused: 0, conflict: 0, skipped: 0 };
  tally[kind][outcome] += 1;
  if (note) notes.push(`${kind}: ${note}`);
}
const codeOf = (error: unknown) => (error instanceof AppError ? error.code : undefined);

async function ensureCourse(db: Firestore, emulator: boolean) {
  const ref = db.doc(`courses/${COURSE_ID}`);
  const snap = await ref.get();
  if (snap.exists) return count('course', 'reused');
  if (!emulator) throw new Error(`Course ${COURSE_ID} does not exist in this project; the seeder never creates it on a real project.`);
  await ref.create({ code: COURSE_ID, name: COURSE_NAME, archived: false, updatedAt: FieldValue.serverTimestamp() });
  count('course', 'created');
}

type Account = { person: DemoPerson; uid: string; email: string };

async function ensureAccount(
  admin: ReturnType<typeof getAdmin>,
  person: DemoPerson,
  email: string,
  password: string,
): Promise<Account | null> {
  const { auth, db } = admin;
  let uid: string;
  try {
    uid = (await auth.getUserByEmail(email)).uid;
    count('auth account', 'reused');
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
    uid = (await auth.createUser({ email, password, displayName: person.name })).uid;
    count('auth account', 'created');
  }

  const actor: Actor = { uid, email };
  const existed = (await userRef(db, uid).get()).exists;
  try {
    const profile = await initializeProfile(db, actor, initializeProfileSchema.parse({ nim: person.nim, name: person.name }));
    if (profile.nim !== person.nim) throw new AppError(409, 'PROFILE_EXISTS', 'Different NIM');
    count('profile', existed ? 'reused' : 'created');
    return { person, uid, email };
  } catch (error) {
    const code = codeOf(error);
    if (code === 'NIM_TAKEN' || code === 'PROFILE_EXISTS') {
      count('profile', 'conflict', `${person.name} (${person.nim}): ${code}, skipped`);
      return null;
    }
    throw error;
  }
}

// Operator grant of Aslab scope (D-001), the same document scripts/seed.ts writes. Never
// reactivates or edits an existing grant.
async function ensureCourseManager(db: Firestore, uid: string) {
  const ref = db.doc(`course_managers/${courseManagerId(COURSE_ID, uid)}`);
  const snap = await ref.get();
  if (snap.exists) {
    if (snap.get('active') === true) return count('aslab scope', 'reused');
    count('aslab scope', 'conflict', 'demo Aslab scope exists but is inactive; not reactivated');
    return;
  }
  await ref.create({ courseId: COURSE_ID, uid, active: true, seededAt: FieldValue.serverTimestamp(), seededBy: 'seed-demo' });
  count('aslab scope', 'created');
}

async function ensureLab(db: Firestore, aslab: Actor, lab: DemoLab): Promise<string | null> {
  const code = lab.code.trim().toUpperCase();
  const index = await labCodeIndexRef(db, code).get();
  if (index.exists) {
    const labId = index.get('labId') as string;
    const existing = await labRef(db, labId).get();
    if (existing.exists && existing.get('courseId') === COURSE_ID && existing.get('archived') !== true) {
      count('lab', 'reused');
      return labId;
    }
    count('lab', 'conflict', `${code} is used by another course or is archived; skipped`);
    return null;
  }
  const input = createLabSchema.parse({
    courseId: COURSE_ID,
    code,
    name: lab.name,
    locationLabel: lab.locationLabel,
    latitude: lab.latitude,
    longitude: lab.longitude,
    radiusM: DEMO_RADIUS_M,
    gracePeriodMin: lab.gracePeriodMin,
    fineAmountIdr: DEMO_FINE_IDR,
  });
  const created = await createLab(db, aslab, input);
  count('lab', 'created');
  return created.id;
}

async function ensureMembership(db: Firestore, aslab: Actor, account: Account, labId: string) {
  const kind = account.person.role === 'asprak' ? 'asprak assignment' : 'praktikan membership';
  if (account.person.role === 'asprak') {
    // Add-only: an ended assignment (e.g. after a transfer rehearsal) is not reactivated.
    const existing = await assistantAssignmentRef(db, labId, account.uid).get();
    if (existing.exists) {
      if (existing.get('active') === true) return count(kind, 'reused');
      count(kind, 'skipped', `${account.person.name}: assignment ended earlier (transferred?), not reactivated`);
      return;
    }
  }
  try {
    const input = { nim: account.person.nim, update: false };
    if (account.person.role === 'asprak') await insertAssistant(db, aslab, labId, input);
    else await insertStudent(db, aslab, labId, input);
    count(kind, 'created');
  } catch (error) {
    const code = codeOf(error);
    if (code === 'ALREADY_EXISTS') return count(kind, 'reused');
    if (code === 'CONFLICT_OTHER_LAB' || code === 'ROLE_CONFLICT') {
      count(kind, 'conflict', `${account.person.name}: ${code}, skipped`);
      return;
    }
    throw error;
  }
}

type SessionRow = { lab: string; pertemuan: number; window: string; outcome: Outcome };

async function ensureSession(db: Firestore, asprak: Actor, labId: string, labCode: string, pertemuan: number, window: Window | null, rows: SessionRow[]) {
  if (!window) {
    count('session', 'skipped', `${labCode} pertemuan ${pertemuan}: too close to midnight WIB, not created`);
    rows.push({ lab: labCode, pertemuan, window: '—', outcome: 'skipped' });
    return;
  }
  const sameDay = await sessionsOfLabOnDay(db, labId, wibDate(window.startAt)).get();
  const existing = sameDay.docs.find((d) => d.get('pertemuan') === pertemuan && d.get('archived') !== true);
  if (existing) {
    count('session', 'reused');
    const start = existing.get('startAt').toDate() as Date;
    rows.push({ lab: labCode, pertemuan, window: formatWib(start), outcome: 'reused' });
    return;
  }
  try {
    const input = createSessionSchema.parse({
      labId,
      title: DEMO_SESSION_TITLE,
      classLabel: DEMO_CLASS_LABEL,
      pertemuan,
      startAt: window.startAt.toISOString(),
      endAt: window.endAt.toISOString(),
    });
    await createSession(db, systemClock, asprak, input);
    count('session', 'created');
    rows.push({ lab: labCode, pertemuan, window: formatWib(window.startAt), outcome: 'created' });
  } catch (error) {
    const code = codeOf(error);
    if (!code) throw error;
    count('session', 'conflict', `${labCode} pertemuan ${pertemuan}: ${code}`);
    rows.push({ lab: labCode, pertemuan, window: formatWib(window.startAt), outcome: 'conflict' });
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      emulator: { type: 'boolean', default: false },
      'start-in': { type: 'string' },
      out: { type: 'string' },
    },
  });
  const config = loadConfig();
  const refusal = guardTarget({
    project: values.project,
    configuredProject: config.FIREBASE_PROJECT_ID,
    emulatorFlag: values.emulator === true,
    firestoreEmulatorHost: config.FIRESTORE_EMULATOR_HOST,
    authEmulatorHost: config.FIREBASE_AUTH_EMULATOR_HOST,
  });
  if (refusal) throw new Error(refusal);
  const emulator = values.emulator === true;

  const password = process.env.SEED_DEMO_PASSWORD ?? '';
  if (password.length < 8) throw new Error('Set SEED_DEMO_PASSWORD (min 8 characters) in backend/.env.');
  const emailBase = process.env.SEED_EMAIL_BASE ?? '';
  plusAddress(emailBase, 'check'); // throws a clear error if the base is missing or invalid
  const startIn = values['start-in'] === undefined ? DEFAULT_START_IN_MIN : Number(values['start-in']);
  const outFile = path.resolve(values.out ?? path.join(__dirname, '..', '..', 'docs', 'DEMO_ACCOUNTS.local.md'));

  const labs = parseDemoLabs(JSON.parse(readFileSync(path.join(__dirname, 'demo-labs.json'), 'utf8')), emulator);
  const people = demoPeople(labs.length);
  const now = new Date();
  const today = todayWindow(now, startIn);
  const tomorrow = tomorrowWindow(now);

  console.log(`Seeding demo data into ${emulator ? 'the Firebase emulators' : 'the REAL project'} "${values.project}" (course ${COURSE_ID}).`);
  const admin = getAdmin(config);
  const { db } = admin;

  await ensureCourse(db, emulator);

  const accounts: Account[] = [];
  for (const person of people) {
    const account = await ensureAccount(admin, person, plusAddress(emailBase, person.emailTag), password);
    if (account) accounts.push(account);
  }
  const aslabAccount = accounts.find((a) => a.person.role === 'aslab');
  if (!aslabAccount) throw new Error('The demo Aslab account could not be prepared; see the conflicts above.');
  const aslab: Actor = { uid: aslabAccount.uid, email: aslabAccount.email };
  await ensureCourseManager(db, aslab.uid);

  const labIds: (string | null)[] = [];
  for (const lab of labs) labIds.push(await ensureLab(db, aslab, lab));

  for (const account of accounts) {
    const labId = account.person.labIndex === null ? null : labIds[account.person.labIndex];
    if (labId) await ensureMembership(db, aslab, account, labId);
  }

  const sessionRows: SessionRow[] = [];
  for (const [i, lab] of labs.entries()) {
    const labId = labIds[i];
    const main = accounts.find((a) => a.person.runsSessions && a.person.labIndex === i);
    if (!labId || !main) continue;
    const asprak: Actor = { uid: main.uid, email: main.email };
    const code = lab.code.toUpperCase();
    await ensureSession(db, asprak, labId, code, TODAY_PERTEMUAN, today, sessionRows);
    await ensureSession(db, asprak, labId, code, TOMORROW_PERTEMUAN, tomorrow, sessionRows);
  }

  // Account list (no password) to the console and to the gitignored local file.
  const labLabel = (p: DemoPerson) => {
    if (p.labIndex === null) return `semua (${COURSE_ID})`;
    const lab = labs[p.labIndex]!;
    return `${lab.code.toUpperCase()} · ${lab.name}`;
  };
  const rows: AccountRow[] = accounts.map((a) => ({
    role: ROLE_LABEL[a.person.role],
    name: a.person.name,
    nim: a.person.nim,
    email: a.email,
    lab: labLabel(a.person),
    note: [a.person.note, a.person.labIndex === 0 && a.person.role !== 'aslab' ? 'lab demo' : undefined].filter(Boolean).join('; '),
  }));
  const table = accountTable(rows);
  const sessions = renderTable(
    ['Lab', 'Pertemuan', 'Mulai', 'Hasil'],
    sessionRows.map((r) => [r.lab, String(r.pertemuan), r.window, r.outcome]),
  );
  const summary = renderTable(
    ['Jenis', 'created', 'reused', 'conflict', 'skipped'],
    Object.entries(tally).map(([kind, t]) => [kind, String(t.created), String(t.reused), String(t.conflict), String(t.skipped)]),
  );

  const doc = [
    '# Akun demo PresensiLab (lokal, jangan di-commit)',
    '',
    `Dibuat oleh \`npm run seed:demo\` pada ${formatWib(now)} untuk project \`${values.project}\`${emulator ? ' (emulator)' : ''}.`,
    `Mata kuliah: ${COURSE_ID} · ${COURSE_NAME}. Lab demo (toleransi ${labs[0]!.gracePeriodMin} menit): ${labs[0]!.code.toUpperCase()}.`,
    'Kata sandi semua akun demo: nilai SEED_DEMO_PASSWORD di backend/.env (tidak ditulis di sini).',
    '',
    '## Akun',
    '',
    table,
    '',
    '## Sesi',
    '',
    sessions,
    '',
    '## Ringkasan',
    '',
    summary,
    '',
    ...(notes.length > 0 ? ['## Catatan', '', ...notes.map((n) => `- ${n}`), ''] : []),
  ].join('\n');
  writeFileSync(outFile, doc, 'utf8');

  console.log(`\n${table}\n\nSesi:\n${sessions}\n\nRingkasan:\n${summary}`);
  if (notes.length > 0) console.log(`\nCatatan:\n${notes.map((n) => `- ${n}`).join('\n')}`);
  console.log(`\nAccount list written to ${outFile}`);
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
