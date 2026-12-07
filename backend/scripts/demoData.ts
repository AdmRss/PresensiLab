/*
 * Pure parts of the demo seeder (scripts/seed-demo.ts): fictional people, NIMs, email
 * addresses, the lab config schema, safety guards, session windows and the account table.
 * No Firebase, no I/O, so everything here is unit-tested (tests/unit/demoData.test.ts).
 */
import { z } from 'zod';

export const COURSE_ID = 'MIK1624502';
export const COURSE_NAME = 'Pengembangan Platform Khusus';

// Real Informatika Undip NIM pattern, from an unused range: 2406012419 + 4 digits.
export const NIM_PREFIX = '2406012419';
export const nimFor = (suffix: number) => {
  if (!Number.isInteger(suffix) || suffix < 0 || suffix > 9999) throw new Error(`NIM suffix out of range: ${suffix}`);
  return `${NIM_PREFIX}${String(suffix).padStart(4, '0')}`;
};

// Lab policy for every demo lab (D-036 minimum fine). Grace comes from the lab config.
export const DEMO_RADIUS_M = 50;
export const DEMO_FINE_IDR = 10_000;
export const DEFAULT_GRACE_MIN = 10;

export const DEMO_SESSION_TITLE = 'Praktikum PPK';
export const DEMO_CLASS_LABEL = 'A';
export const TODAY_PERTEMUAN = 1;
export const TOMORROW_PERTEMUAN = 2;
export const SESSION_MINUTES = 100;
export const MIN_SESSION_MINUTES = 30;
export const DEFAULT_START_IN_MIN = 15;

export const TRANSFER_DEMO_NOTE = 'untuk demo pindah Asprak';

export type DemoRole = 'aslab' | 'asprak' | 'praktikan';

export type DemoPerson = {
  role: DemoRole;
  name: string;
  nim: string;
  emailTag: string; // the part after "+" in the plus-address
  labIndex: number | null; // index into demo-labs.json; null for the Aslab
  runsSessions: boolean; // the lab's main Asprak creates its sessions
  note?: string;
};

// Fictional people with common Indonesian names. First names are unique (email tags).
const ASPRAK = ['Nadia Putri', 'Andi Saputra', 'Dewi Lestari'];
const EXTRA_ASPRAK = 'Fajar Nugroho';
const PRAKTIKAN = [
  'Budi Santoso',
  'Siti Rahmawati',
  'Agus Setiawan',
  'Putri Ayu',
  'Dimas Prasetyo',
  'Rina Kartika',
  'Yoga Firmansyah',
  'Indah Permata',
  'Bayu Wicaksono',
  'Lestari Handayani',
];

const firstName = (name: string) => name.split(' ')[0]!.toLowerCase();

export function demoPeople(labCount: number): DemoPerson[] {
  if (!Number.isInteger(labCount) || labCount < 1) throw new Error('At least one demo lab is required');
  const people: DemoPerson[] = [
    { role: 'aslab', name: 'Rizky Pratama', nim: nimFor(1), emailTag: 'aslab', labIndex: null, runsSessions: false },
  ];
  ASPRAK.forEach((name, i) => {
    people.push({
      role: 'asprak',
      name,
      nim: nimFor(11 + i),
      emailTag: `asprak.${firstName(name)}`,
      labIndex: i % labCount,
      // One main Asprak per lab creates its sessions; with fewer labs the rest just assist.
      runsSessions: i < labCount,
    });
  });
  // Assigned to the first lab but on no seeded session, so the Asprak transfer can be shown
  // (D-037 blocks a transfer while the Asprak is listed on an unfinished session).
  people.push({
    role: 'asprak',
    name: EXTRA_ASPRAK,
    nim: nimFor(11 + ASPRAK.length),
    emailTag: `asprak.${firstName(EXTRA_ASPRAK)}`,
    labIndex: 0,
    runsSessions: false,
    note: TRANSFER_DEMO_NOTE,
  });
  PRAKTIKAN.forEach((name, i) => {
    people.push({
      role: 'praktikan',
      name,
      nim: nimFor(101 + i),
      emailTag: `praktikan.${firstName(name)}`,
      labIndex: i % labCount,
      runsSessions: false,
    });
  });
  return people;
}

// Gmail plus-addressing: "name@gmail.com" + "aslab" -> "name+aslab@gmail.com".
const emailSchema = z.email();
export function plusAddress(base: string, tag: string): string {
  const trimmed = base.trim();
  if (!emailSchema.safeParse(trimmed).success) throw new Error('SEED_EMAIL_BASE must be a valid email address');
  if (!/^[a-z0-9.]+$/.test(tag)) throw new Error(`Invalid email tag: ${tag}`);
  const at = trimmed.lastIndexOf('@');
  const local = trimmed.slice(0, at).split('+')[0];
  return `${local}+${tag}@${trimmed.slice(at + 1)}`.toLowerCase();
}

// backend/scripts/demo-labs.json. `_todo` is a free-text note for whoever fills the file in.
export const demoLabSchema = z
  .object({
    code: z.string().trim().min(2).max(20),
    name: z.string().trim().min(1).max(100),
    locationLabel: z.string().trim().min(1).max(120),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    gracePeriodMin: z.number().int().min(0).max(60).default(DEFAULT_GRACE_MIN),
    _todo: z.string().optional(),
  })
  .strict();
export const demoLabsSchema = z.array(demoLabSchema).min(1).max(10);
export type DemoLab = z.infer<typeof demoLabSchema>;

export const isPlaceholder = (lab: Pick<DemoLab, 'code' | 'name' | 'locationLabel'>) =>
  [lab.code, lab.name, lab.locationLabel].some((v) => v.trim().toUpperCase().startsWith('TODO'));

export function parseDemoLabs(raw: unknown, allowPlaceholders: boolean): DemoLab[] {
  const parsed = demoLabsSchema.safeParse(raw);
  if (!parsed.success) {
    const where = parsed.error.issues.map((i) => i.path.join('.') || '(root)').join(', ');
    throw new Error(`scripts/demo-labs.json is invalid at: ${where}`);
  }
  const codes = parsed.data.map((l) => l.code.toUpperCase());
  if (new Set(codes).size !== codes.length) throw new Error('scripts/demo-labs.json has duplicate lab codes');
  if (!allowPlaceholders && parsed.data.some(isPlaceholder)) {
    throw new Error('scripts/demo-labs.json still has TODO placeholders; fill in the real labs first');
  }
  return parsed.data;
}

// Where the seeder may write. Returns an error message, or null when it is safe to go on.
export function guardTarget(o: {
  project: string | undefined;
  configuredProject: string | undefined;
  emulatorFlag: boolean;
  firestoreEmulatorHost: string | undefined;
  authEmulatorHost: string | undefined;
}): string | null {
  if (!o.project) return 'Pass --project <firebase-project-id>.';
  if (o.project !== o.configuredProject) {
    return `--project ${o.project} does not match FIREBASE_PROJECT_ID (${o.configuredProject ?? 'unset'}).`;
  }
  const anyEmulator = Boolean(o.firestoreEmulatorHost || o.authEmulatorHost);
  if (anyEmulator && !o.emulatorFlag) {
    return 'An *_EMULATOR_HOST variable is set; pass --emulator to seed the emulators, or unset it to seed the real project.';
  }
  if (o.emulatorFlag && !(o.firestoreEmulatorHost && o.authEmulatorHost)) {
    return '--emulator needs both FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST.';
  }
  return null;
}

// Asia/Jakarta is UTC+7 all year.
const WIB_MS = 7 * 3_600_000;
const MIN_MS = 60_000;
export const wibDate = (instant: Date) => new Date(instant.getTime() + WIB_MS).toISOString().slice(0, 10);
const wibMidnightAfter = (instant: Date) => {
  const d = new Date(instant.getTime() + WIB_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - WIB_MS);
};

export type Window = { startAt: Date; endAt: Date };

// Today's session: starts `startInMin` minutes from now, rounded up to the next whole
// minute; 100 minutes long, trimmed at WIB midnight; skipped (null) when less than 30
// minutes would remain. Whole minutes keep the demo timeline exact (owner, slice 13).
export function todayWindow(now: Date, startInMin: number): Window | null {
  if (!Number.isInteger(startInMin) || startInMin < 1 || startInMin > 600) throw new Error('--start-in must be 1–600 minutes');
  const start = Math.ceil((now.getTime() + startInMin * MIN_MS) / MIN_MS) * MIN_MS;
  const startAt = new Date(start);
  if (wibDate(startAt) !== wibDate(now)) return null;
  const end = Math.min(start + SESSION_MINUTES * MIN_MS, wibMidnightAfter(now).getTime());
  if (end - start < MIN_SESSION_MINUTES * MIN_MS) return null;
  return { startAt, endAt: new Date(end) };
}

// Tomorrow's session: 08.00–09.40 WIB.
export function tomorrowWindow(now: Date): Window {
  const startAt = new Date(wibMidnightAfter(now).getTime() + 8 * 60 * MIN_MS);
  return { startAt, endAt: new Date(startAt.getTime() + SESSION_MINUTES * MIN_MS) };
}

export const formatWib = (instant: Date) => {
  const d = new Date(instant.getTime() + WIB_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())} WIB`;
};

export type AccountRow = { role: string; name: string; nim: string; email: string; lab: string; note: string };

const cell = (v: string) => v.replace(/\|/g, '\\|');
export function renderTable(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`;
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n');
}

export const accountTable = (rows: AccountRow[]) =>
  renderTable(
    ['Peran', 'Nama', 'NIM', 'Email', 'Lab', 'Catatan'],
    rows.map((r) => [r.role, r.name, r.nim, r.email, r.lab, r.note]),
  );

export const ROLE_LABEL: Record<DemoRole, string> = { aslab: 'Aslab', asprak: 'Asprak', praktikan: 'Praktikan' };
