// DASH-002 period filter in Asia/Jakarta (UTC+7 all year, so a fixed offset is exact):
// Hari = WIB midnight to midnight, Minggu = Monday 00.00 WIB for seven days, Bulan = the 1st
// 00.00 WIB to the next 1st. Ranges are [start, end).

export type PeriodKind = 'day' | 'week' | 'month';
export type Period = { start: Date; end: Date };

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const DAYS = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
const MONTH_NAMES = [
  'JANUARI',
  'FEBRUARI',
  'MARET',
  'APRIL',
  'MEI',
  'JUNI',
  'JULI',
  'AGUSTUS',
  'SEPTEMBER',
  'OKTOBER',
  'NOVEMBER',
  'DESEMBER',
];

export const PERIOD_OPTIONS: { key: PeriodKind; label: string }[] = [
  { key: 'day', label: 'Hari' },
  { key: 'week', label: 'Minggu' },
  { key: 'month', label: 'Bulan' },
];

// WIB wall-clock parts of an instant.
const wib = (instant: Date) => {
  const w = new Date(instant.getTime() + WIB_OFFSET_MS);
  return { y: w.getUTCFullYear(), m: w.getUTCMonth(), d: w.getUTCDate(), dow: w.getUTCDay() };
};
// WIB wall-clock midnight of (y, m, d) as a UTC instant; Date.UTC normalizes overflowing days/months.
const wibMidnight = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d) - WIB_OFFSET_MS);

export function periodRange(kind: PeriodKind, anchor: Date): Period {
  const { y, m, d, dow } = wib(anchor);
  if (kind === 'day') return { start: wibMidnight(y, m, d), end: wibMidnight(y, m, d + 1) };
  if (kind === 'week') {
    const sinceMonday = (dow + 6) % 7;
    return { start: wibMidnight(y, m, d - sinceMonday), end: wibMidnight(y, m, d - sinceMonday + 7) };
  }
  return { start: wibMidnight(y, m, 1), end: wibMidnight(y, m + 1, 1) };
}

// The start of the period `delta` steps away (a valid anchor for that period).
export function shiftPeriod(kind: PeriodKind, anchor: Date, delta: number): Date {
  const { start } = periodRange(kind, anchor);
  if (kind === 'day') return new Date(start.getTime() + delta * DAY_MS);
  if (kind === 'week') return new Date(start.getTime() + delta * 7 * DAY_MS);
  const { y, m } = wib(start);
  return wibMidnight(y, m + delta, 1);
}

export const inPeriod = (instant: Date | null | undefined, p: Period) =>
  !!instant && instant.getTime() >= p.start.getTime() && instant.getTime() < p.end.getTime();

// "SENIN · 7 DES 2026", "MINGGU · 7–13 DES 2026", "DESEMBER 2026"
export function periodLabel(kind: PeriodKind, p: Period): string {
  const a = wib(p.start);
  if (kind === 'day') return `${DAYS[a.dow]} · ${a.d} ${MONTHS[a.m]} ${a.y}`;
  if (kind === 'month') return `${MONTH_NAMES[a.m]} ${a.y}`;
  const b = wib(new Date(p.end.getTime() - DAY_MS));
  if (a.y !== b.y) return `MINGGU · ${a.d} ${MONTHS[a.m]} ${a.y}–${b.d} ${MONTHS[b.m]} ${b.y}`;
  if (a.m !== b.m) return `MINGGU · ${a.d} ${MONTHS[a.m]}–${b.d} ${MONTHS[b.m]} ${b.y}`;
  return `MINGGU · ${a.d}–${b.d} ${MONTHS[a.m]} ${a.y}`;
}

const NOUN: Record<PeriodKind, string> = { day: 'hari', week: 'minggu', month: 'bulan' };

// "Sesi minggu ini" for the current period, "Sesi minggu itu" for another one.
export const periodNoun = (kind: PeriodKind, p: Period, now: Date) =>
  `${NOUN[kind]} ${inPeriod(now, p) ? 'ini' : 'itu'}`;
