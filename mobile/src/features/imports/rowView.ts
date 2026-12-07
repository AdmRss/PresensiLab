import type { ImportKind } from './templates';
import type { CommitSummary, ImportRow, JobCounts, RowAction, RowState } from './types';

// Pure view rules for the Tinjau impor list (DESIGN §3 import-row chips, §4 DecisionToggle,
// D-035). The server decides states and enforces the same action rules again.

export type RowChip =
  | { kind: 'importRow'; status: RowState; label?: string }
  | { kind: 'leave'; status: 'rejected'; label: string }
  | { kind: 'payment'; status: 'failed'; label: string };

export const ERROR_LABELS: Record<string, string> = {
  COLUMN_COUNT: 'KOLOM TIDAK SESUAI',
  NIM_EMPTY: 'NIM KOSONG',
  NIM_INVALID: 'NIM TIDAK VALID',
  LAB_EMPTY: 'KODE LAB KOSONG',
  LAB_NOT_FOUND: 'LAB TIDAK DIKENAL',
  LAB_ARCHIVED: 'LAB DIARSIPKAN',
  EMAIL_INVALID: 'EMAIL TIDAK VALID',
  EMAIL_MISMATCH: 'EMAIL TIDAK COCOK',
  NAME_INVALID: 'NAMA TERLALU PANJANG',
  ROLE_CONFLICT: 'PERAN BENTROK',
  COURSE_EMPTY: 'KODE MK KOSONG',
  COURSE_MISMATCH: 'KODE MK BERBEDA',
  CODE_EMPTY: 'KODE LAB KOSONG',
  CODE_INVALID: 'KODE LAB TIDAK VALID',
  NAME_EMPTY: 'NAMA LAB KOSONG',
  LOCATION_EMPTY: 'LOKASI KOSONG',
  LOCATION_INVALID: 'LOKASI TERLALU PANJANG',
  LAT_INVALID: 'LATITUDE TIDAK VALID',
  LNG_INVALID: 'LONGITUDE TIDAK VALID',
  RADIUS_INVALID: 'RADIUS MIN. 50 M',
  GRACE_INVALID: 'TOLERANSI 0–60 MENIT',
  FINE_INVALID: 'DENDA Rp10.000–1.000.000',
  CODE_TAKEN: 'KODE DIPAKAI MK LAIN',
};

const ERROR_TEXT: Record<string, string> = {
  COLUMN_COUNT: 'Jumlah kolom lebih banyak dari header. Koordinat berkoma desimal harus diberi tanda kutip.',
  LAB_NOT_FOUND: 'Kode lab tidak ada di mata kuliah ini.',
  EMAIL_MISMATCH: 'Email tidak sama dengan email akun ber-NIM ini.',
  ROLE_CONFLICT: 'Di mata kuliah yang sama, satu orang tidak boleh menjadi Praktikan sekaligus Asprak.',
  COURSE_MISMATCH: 'Kode MK harus sama dengan mata kuliah yang sedang dikelola.',
  CODE_TAKEN: 'Kode lab sudah dipakai mata kuliah lain.',
};

const WARNING_TEXT: Record<string, string> = {
  NAME_EMPTY: 'Nama kosong; nama dari akun yang dipakai.',
  EMAIL_EMPTY: 'Email kosong; kecocokan email tidak diperiksa.',
  NAME_DIFFERS: 'Nama berbeda dari akun; nama akun yang disimpan.',
  LAB_NAME_DUPLICATE: 'Nama lab sama dengan lab lain.',
};

const pad2 = (n: number) => String(n).padStart(2, '0');
export const rowLabel = (n: number) => `#${pad2(n)}`;

export const isClosed = (row: Pick<ImportRow, 'commitStatus'>) =>
  row.commitStatus === 'committed' || row.commitStatus === 'denied';

export function rowChip(row: ImportRow): RowChip {
  if (row.commitStatus === 'committed') {
    return { kind: 'importRow', status: 'valid', label: row.result === 'updated' ? 'DIPERBARUI' : 'DITAMBAHKAN' };
  }
  if (row.commitStatus === 'denied') return { kind: 'leave', status: 'rejected', label: 'DITOLAK' };
  if (row.commitStatus === 'failed') return { kind: 'payment', status: 'failed', label: '✕ GAGAL' };
  if (row.validationStatus === 'error') {
    return { kind: 'importRow', status: 'error', label: ERROR_LABELS[row.errorCode ?? ''] ?? 'ERROR' };
  }
  if (row.validationStatus === 'duplicate_in_file' && row.duplicateOf) {
    return { kind: 'importRow', status: 'duplicate_in_file', label: `DUPLIKAT · BARIS ${rowLabel(row.duplicateOf)}` };
  }
  return { kind: 'importRow', status: row.validationStatus };
}

// One sentence under the row explaining what to do next.
export function rowHint(row: ImportRow): string | null {
  if (row.commitStatus === 'committed' || row.commitStatus === 'denied') return null;
  if (row.commitStatus === 'failed') {
    return row.commitError === 'STATE_CHANGED'
      ? 'Data berubah sejak ditinjau. Periksa status barunya lalu pilih lagi.'
      : 'Gagal disimpan. Ketuk Simpan untuk mencoba lagi.';
  }
  switch (row.validationStatus) {
    case 'error':
      return ERROR_TEXT[row.errorCode ?? ''] ?? 'Perbaiki baris ini lewat Edit sebelum bisa diterima.';
    case 'warning':
      return row.warnings.map((w) => WARNING_TEXT[w] ?? w).join(' ');
    case 'duplicate_in_file':
      return `Sama dengan baris ${rowLabel(row.duplicateOf ?? 0)}; baris pertama yang dipakai.`;
    case 'already_exists':
      return 'Sudah terdaftar. Pilih Perbarui untuk menyegarkan datanya, atau Tolak.';
    case 'conflict_other_lab':
      return 'Sudah terdaftar di lab lain. Pindahkan dulu, lalu ketuk Cek ulang akun.';
    case 'waiting_registration':
      return 'Akun dengan NIM ini belum terdaftar. Setelah mendaftar, ketuk Cek ulang akun.';
    default:
      return null;
  }
}

export type ToggleOption = { action: RowAction; label: string; enabled: boolean; selected: boolean };

// Terima / Tolak, plus Perbarui only on already_exists. Terima is disabled until the row
// validates; on waiting rows Tolak toggles (tapping it again keeps the row waiting).
export function toggleOptions(row: ImportRow): ToggleOption[] {
  const state = row.validationStatus;
  const accepting = state === 'valid' || state === 'warning';
  const options: ToggleOption[] = [
    { action: 'insert', label: 'Terima', enabled: accepting, selected: accepting && row.action === 'insert' },
  ];
  if (state === 'already_exists') {
    options.push({ action: 'update', label: 'Perbarui', enabled: true, selected: row.action === 'update' });
  }
  options.push({ action: 'deny', label: 'Tolak', enabled: true, selected: row.action === 'deny' });
  return options;
}

// What tapping an option sends, or null when nothing changes.
export function actionForTap(row: ImportRow, option: ToggleOption): RowAction | null {
  if (!option.enabled) return null;
  if (row.validationStatus === 'waiting_registration' && option.action === 'deny') {
    return row.action === 'deny' ? 'insert' : 'deny';
  }
  return option.selected ? null : option.action;
}

export type RowFilter = 'all' | 'valid' | 'error' | 'duplicate' | 'existing' | 'conflict' | 'waiting';

export const FILTERS: { key: RowFilter; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'valid', label: 'Valid' },
  { key: 'error', label: 'Error' },
  { key: 'duplicate', label: 'Duplikat' },
  { key: 'existing', label: 'Sudah ada' },
  { key: 'conflict', label: 'Lab lain' },
  { key: 'waiting', label: 'Menunggu' },
];

const FILTER_STATES: Record<Exclude<RowFilter, 'all'>, RowState[]> = {
  valid: ['valid', 'warning'],
  error: ['error'],
  duplicate: ['duplicate_in_file'],
  existing: ['already_exists'],
  conflict: ['conflict_other_lab'],
  waiting: ['waiting_registration'],
};

export const filterRows = (rows: ImportRow[], filter: RowFilter) =>
  filter === 'all' ? rows : rows.filter((r) => FILTER_STATES[filter].includes(r.validationStatus));

// "32 baris · 26 valid · 3 error · 2 duplikat · 1 menunggu registrasi" (open rows only).
export function summaryLine(c: JobCounts): string {
  const parts = [`${c.total} baris`, `${c.valid + c.warning} valid`];
  if (c.error) parts.push(`${c.error} error`);
  if (c.duplicate) parts.push(`${c.duplicate} duplikat`);
  if (c.existing) parts.push(`${c.existing} sudah ada`);
  if (c.conflict) parts.push(`${c.conflict} di lab lain`);
  if (c.waiting) parts.push(`${c.waiting} menunggu registrasi`);
  if (c.created + c.updated) parts.push(`${c.created + c.updated} tersimpan`);
  if (c.denied) parts.push(`${c.denied} ditolak`);
  return parts.join(' · ');
}

export const commitSummaryLine = (s: CommitSummary) =>
  `${s.created} ditambahkan · ${s.updated} diperbarui · ${s.failed} gagal · ${s.waiting} menunggu registrasi · ${s.denied} ditolak`;

// What "Simpan" will do with the open rows (shown before committing).
export function commitPreview(rows: ImportRow[]) {
  const open = rows.filter((r) => !isClosed(r));
  const waiting = open.filter((r) => r.validationStatus === 'waiting_registration' && r.action !== 'deny').length;
  const deny = open.filter((r) => r.action === 'deny').length;
  return { save: open.length - waiting - deny, deny, waiting };
}

export function rowTexts(kind: ImportKind, row: ImportRow): { title: string; subtitle: string } {
  const f = row.fields;
  if (kind === 'labs') {
    return { title: f.nama_lab || '—', subtitle: `${f.kode_lab || '—'} · ${f.lokasi || '—'}` };
  }
  return { title: f.nama || '—', subtitle: `${f.nim || '—'} · ${(f.kode_lab || '—').toUpperCase()}` };
}

// Field labels for the edit sheet (template keys stay as the CSV header names).
export const FIELD_LABELS: Record<string, { label: string; mono?: boolean; numeric?: boolean; unit?: string }> = {
  nim: { label: 'NIM', mono: true },
  nama: { label: 'Nama' },
  email: { label: 'Email' },
  kode_lab: { label: 'Kode lab', mono: true },
  kode_mk: { label: 'Kode MK', mono: true },
  nama_lab: { label: 'Nama lab' },
  lokasi: { label: 'Lokasi' },
  latitude: { label: 'Latitude', mono: true, numeric: true },
  longitude: { label: 'Longitude', mono: true, numeric: true },
  radius_m: { label: 'Radius', mono: true, numeric: true, unit: 'm' },
  grace_period_min: { label: 'Toleransi', mono: true, numeric: true, unit: 'menit' },
  fine_amount_idr: { label: 'Denda', mono: true, numeric: true, unit: 'Rp' },
};

export const JOB_STATE_LABELS = { open: 'BELUM DISIMPAN', partial: 'SEBAGIAN', completed: 'SELESAI' } as const;
