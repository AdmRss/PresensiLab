import { describe, expect, it } from 'vitest';

import { createImportSchema, patchRowSchema, rowIdsSchema } from '../../src/modules/imports/schemas';
import {
  allowedActions,
  classifyLab,
  classifyPerson,
  duplicateMap,
  isCommittable,
  jobState,
  nextAction,
  normalizeLab,
  normalizePerson,
  parseDecimal,
  parseRupiah,
  summarize,
  type LabLookup,
  type PersonLookup,
} from '../../src/modules/imports/validate';

const COURSE = 'C1';
const lab = { id: 'LAB1', courseId: COURSE, archived: false };
const account = { uid: 'U1', name: 'Rizky Pratama', nim: '0240601', email: 'rizky@kampus.ac.id' };

const person = (over: Partial<Record<'nim' | 'nama' | 'email' | 'kode_lab', string>> = {}) => ({
  nim: '0240601',
  nama: 'Rizky Pratama',
  email: 'rizky@kampus.ac.id',
  kode_lab: 'jarkom-a',
  ...over,
});

const lookup = (over: Partial<PersonLookup> = {}): PersonLookup => ({
  lab,
  account,
  membership: null,
  assignedHere: false,
  assistantInCourse: false,
  ...over,
});

const classifyStudent = (fields = person(), l = lookup(), dup: number | null = null, mismatch = false) =>
  classifyPerson('students', COURSE, normalizePerson(fields, mismatch), l, dup);

describe('Praktikan / Asprak row states (BR-006)', () => {
  it('valid when the account exists and nothing conflicts; NIM keeps leading zeros', () => {
    const n = normalizePerson(person());
    expect(n.values.nim).toBe('0240601');
    expect(n.values.labCode).toBe('JARKOM-A');
    expect(classifyStudent().state).toBe('valid');
  });

  it('errors: column count, empty/invalid NIM, lab missing or out of scope, archived lab, email', () => {
    expect(classifyStudent(person(), lookup(), null, true).errorCode).toBe('COLUMN_COUNT');
    expect(classifyStudent(person({ nim: ' ' })).errorCode).toBe('NIM_EMPTY');
    expect(classifyStudent(person({ nim: '12/34' })).errorCode).toBe('NIM_INVALID');
    expect(classifyStudent(person({ kode_lab: '' })).errorCode).toBe('LAB_EMPTY');
    expect(classifyStudent(person(), lookup({ lab: null })).errorCode).toBe('LAB_NOT_FOUND');
    expect(classifyStudent(person(), lookup({ lab: { ...lab, courseId: 'OTHER' } })).errorCode).toBe('LAB_NOT_FOUND');
    expect(classifyStudent(person(), lookup({ lab: { ...lab, archived: true } })).errorCode).toBe('LAB_ARCHIVED');
    expect(classifyStudent(person({ email: 'bukan-email' })).errorCode).toBe('EMAIL_INVALID');
    expect(classifyStudent(person({ email: 'lain@kampus.ac.id' })).errorCode).toBe('EMAIL_MISMATCH');
    expect(classifyStudent(person({ email: 'RIZKY@kampus.ac.id' })).state).toBe('valid'); // case-insensitive
  });

  it('warnings: empty nama or email, nama differs from the account', () => {
    expect(classifyStudent(person({ nama: '' })).warnings).toEqual(['NAME_EMPTY']);
    expect(classifyStudent(person({ email: '' })).warnings).toEqual(['EMAIL_EMPTY']);
    const differs = classifyStudent(person({ nama: 'Rizky P.' }));
    expect(differs.state).toBe('warning');
    expect(differs.warnings).toEqual(['NAME_DIFFERS']);
  });

  it('duplicate, waiting, already_exists and conflict_other_lab', () => {
    expect(classifyStudent(person(), lookup(), 3)).toMatchObject({ state: 'duplicate_in_file', duplicateOf: 3 });
    expect(classifyStudent(person(), lookup({ account: null })).state).toBe('waiting_registration');
    expect(classifyStudent(person(), lookup({ membership: { id: 'C1_U1', labId: 'LAB1', active: true } })).state).toBe('already_exists');
    expect(classifyStudent(person(), lookup({ membership: { id: 'C1_U1', labId: 'LAB2', active: true } }))).toMatchObject({
      state: 'conflict_other_lab',
      conflictLabId: 'LAB2',
      conflictMembershipId: 'C1_U1',
    });
    expect(classifyStudent(person(), lookup({ membership: { id: 'C1_U1', labId: 'LAB2', active: false } })).state).toBe('valid');
  });

  it('role conflicts follow single insert: Praktikan vs Asprak in the same course', () => {
    expect(classifyStudent(person(), lookup({ assistantInCourse: true })).errorCode).toBe('ROLE_CONFLICT');
    const asAssistant = (l: PersonLookup) => classifyPerson('assistants', COURSE, normalizePerson(person()), l, null);
    expect(asAssistant(lookup({ membership: { id: 'C1_U1', labId: 'LAB1', active: true } })).errorCode).toBe('ROLE_CONFLICT');
    expect(asAssistant(lookup({ assignedHere: true })).state).toBe('already_exists');
    expect(asAssistant(lookup()).state).toBe('valid');
  });

  it('duplicates: first row kept; Praktikan by NIM, Asprak by NIM + lab', () => {
    const rows = [
      { rowNumber: 1, fields: person() },
      { rowNumber: 3, fields: person({ kode_lab: 'JARKOM-B' }) },
      { rowNumber: 2, fields: person({ nim: '0240602' }) },
      { rowNumber: 4, fields: person({ nim: '' }) },
    ];
    expect([...duplicateMap('students', rows)]).toEqual([[3, 1]]);
    expect([...duplicateMap('assistants', rows)]).toEqual([]);
  });
});

describe('lab row states', () => {
  const labFields = (over: Record<string, string> = {}) => ({
    kode_mk: 'c1',
    kode_lab: 'jarkom-a',
    nama_lab: 'Lab Jaringan',
    lokasi: 'Gedung B lantai 2',
    latitude: '-6,9730',
    longitude: '107.6305',
    radius_m: '50',
    grace_period_min: '10',
    fine_amount_idr: '10.000',
    ...over,
  });
  const labLookup = (over: Partial<LabLookup> = {}): LabLookup => ({ courseCode: 'C1', existing: null, nameTakenInCourse: false, ...over });
  const classify = (fields = labFields(), l = labLookup(), dup: number | null = null, repeated = false) =>
    classifyLab(COURSE, normalizeLab(fields), l, dup, repeated);

  it('normalizes decimal comma coordinates and rupiah with thousands dots', () => {
    const n = normalizeLab(labFields());
    expect(n.values.latitude).toBe(-6.973);
    expect(n.values.fineAmountIdr).toBe(10000);
    expect(classify().state).toBe('valid');
    expect(parseDecimal('1,2,3')).toBeNull();
    expect(parseRupiah('10.00')).toBeNull();
    expect(parseRupiah('2500')).toBe(2500);
  });

  it('errors use the POST /labs limits and the managed course', () => {
    expect(classify(labFields({ kode_mk: 'C2' })).errorCode).toBe('COURSE_MISMATCH');
    expect(classify(labFields({ radius_m: '49' })).errorCode).toBe('RADIUS_INVALID');
    expect(classify(labFields({ grace_period_min: '61' })).errorCode).toBe('GRACE_INVALID');
    expect(classify(labFields({ fine_amount_idr: '0' })).errorCode).toBe('FINE_INVALID');
    expect(classify(labFields({ fine_amount_idr: '9.999' })).errorCode).toBe('FINE_INVALID');
    expect(classify(labFields({ fine_amount_idr: '10000' })).state).toBe('valid');
    expect(classify(labFields({ latitude: '91' })).errorCode).toBe('LAT_INVALID');
    expect(classify(labFields({ longitude: 'abc' })).errorCode).toBe('LNG_INVALID');
    expect(classify(labFields({ kode_lab: 'a b' })).errorCode).toBe('CODE_INVALID');
    expect(classify(labFields(), labLookup({ existing: { id: 'X', courseId: 'C2', archived: false } })).errorCode).toBe('CODE_TAKEN');
  });

  it('already_exists in this course; repeated names only warn', () => {
    expect(classify(labFields(), labLookup({ existing: { id: 'X', courseId: COURSE, archived: false } })).state).toBe('already_exists');
    expect(classify(labFields(), labLookup({ nameTakenInCourse: true })).warnings).toEqual(['LAB_NAME_DUPLICATE']);
    expect(classify(labFields(), labLookup(), null, true).state).toBe('warning');
    expect(classify(labFields(), labLookup(), 2).state).toBe('duplicate_in_file');
  });
});

describe('DecisionToggle rules and summary', () => {
  it('allows Terima only for valid rows, Perbarui only for existing ones, Tolak always', () => {
    expect(allowedActions('valid')).toEqual(['insert', 'deny']);
    expect(allowedActions('error')).toEqual(['deny']);
    expect(allowedActions('duplicate_in_file')).toEqual(['deny']);
    expect(allowedActions('conflict_other_lab')).toEqual(['deny']);
    expect(allowedActions('already_exists')).toEqual(['update', 'deny']);
    expect(allowedActions('waiting_registration')).toEqual(['insert', 'deny']); // insert = keep waiting
    expect(isCommittable('waiting_registration', 'insert')).toBe(false);
    expect(isCommittable('waiting_registration', 'deny')).toBe(true);
  });

  it('keeps a still-allowed choice, resets on state change, and keeps Tolak on recheck', () => {
    expect(nextAction('deny', 'valid', 'valid')).toBe('deny');
    expect(nextAction('insert', 'error', 'valid')).toBe('insert');
    expect(nextAction('deny', 'error', 'valid')).toBe('insert');
    expect(nextAction('deny', 'waiting_registration', 'valid', true)).toBe('deny');
    expect(nextAction('insert', 'waiting_registration', 'valid', true)).toBe('insert');
  });

  it('summarizes outcomes and completes only with no pending or failed rows', () => {
    const counts = summarize([
      { validationStatus: 'valid', commitStatus: 'committed', result: 'created' },
      { validationStatus: 'already_exists', commitStatus: 'committed', result: 'updated' },
      { validationStatus: 'error', commitStatus: 'denied', result: null },
      { validationStatus: 'waiting_registration', commitStatus: 'pending', result: null },
      { validationStatus: 'already_exists', commitStatus: 'failed', result: null },
    ]);
    expect(counts).toMatchObject({ total: 5, created: 1, updated: 1, denied: 1, waiting: 1, failed: 1, pending: 1 });
    expect(jobState(counts)).toBe('partial');
    expect(jobState(summarize([{ validationStatus: 'valid', commitStatus: 'committed', result: 'created' }]))).toBe('completed');
    expect(jobState(summarize([{ validationStatus: 'valid', commitStatus: 'pending', result: null }]))).toBe('open');
  });
});

describe('import schemas reject manipulated client data (IMP-003-AC05)', () => {
  const body = (rows: unknown[], extra: Record<string, unknown> = {}) => ({
    type: 'students',
    courseId: 'C1',
    filename: 'praktikan.csv',
    rows,
    ...extra,
  });

  it('accepts plain parsed rows', () => {
    expect(createImportSchema.safeParse(body([{ rowNumber: 1, fields: person() }])).success).toBe(true);
  });

  it('rejects client-sent states, wrong template keys, duplicate row numbers and oversize files', () => {
    expect(createImportSchema.safeParse(body([{ rowNumber: 1, fields: person(), validationStatus: 'valid' }])).success).toBe(false);
    expect(createImportSchema.safeParse(body([{ rowNumber: 1, fields: { ...person(), role: 'aslab' } }])).success).toBe(false);
    expect(createImportSchema.safeParse(body([{ rowNumber: 1, fields: { nim: '1' } }])).success).toBe(false);
    expect(createImportSchema.safeParse(body([{ rowNumber: 1, fields: person() }], { ownerUid: 'x' })).success).toBe(false);
    expect(
      createImportSchema.safeParse(body([{ rowNumber: 1, fields: person() }, { rowNumber: 1, fields: person() }])).success,
    ).toBe(false);
    const many = Array.from({ length: 501 }, (_, i) => ({ rowNumber: i + 1, fields: person() }));
    expect(createImportSchema.safeParse(body(many)).success).toBe(false);
    expect(createImportSchema.safeParse({ ...body([{ rowNumber: 1, fields: person() }]), type: 'labs' }).success).toBe(false);
  });

  it('PATCH and row-id bodies are strict', () => {
    expect(patchRowSchema.safeParse({}).success).toBe(false);
    expect(patchRowSchema.safeParse({ action: 'insert' }).success).toBe(true);
    expect(patchRowSchema.safeParse({ action: 'commit' }).success).toBe(false);
    expect(patchRowSchema.safeParse({ action: 'deny', commitStatus: 'committed' }).success).toBe(false);
    expect(rowIdsSchema.safeParse({ rowIds: ['1', '02'] }).success).toBe(true);
    expect(rowIdsSchema.safeParse({ rowIds: ['../x'] }).success).toBe(false);
  });
});
