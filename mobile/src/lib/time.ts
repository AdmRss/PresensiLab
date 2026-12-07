// Asia/Jakarta (WIB) is UTC+7 all year, so a fixed offset is exact and independent of the
// device time zone. Stored instants are UTC; everything shown to users is WIB (DESIGN §1).
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const DAYS = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];

// The instant shifted so its UTC fields read as WIB wall-clock fields.
const wib = (instant: Date) => new Date(instant.getTime() + WIB_OFFSET_MS);
const pad = (n: number) => String(n).padStart(2, '0');

export const jakartaDate = (instant: Date) => wib(instant).toISOString().slice(0, 10);

// "08.00"
export const formatTime = (instant: Date) => {
  const w = wib(instant);
  return `${pad(w.getUTCHours())}.${pad(w.getUTCMinutes())}`;
};

// "08.00–10.00 WIB"
export const formatTimeRange = (start: Date, end: Date) =>
  `${formatTime(start)}–${formatTime(end)} WIB`;

// "SENIN · 7 DES 2026"
export const formatDate = (instant: Date) => {
  const w = wib(instant);
  return `${DAYS[w.getUTCDay()]} · ${w.getUTCDate()} ${MONTHS[w.getUTCMonth()]} ${w.getUTCFullYear()}`;
};

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// Form date "2026-12-07" (a WIB calendar date) → "Senin, 7 Des 2026". Unparseable input is
// returned unchanged.
export function formatDateLong(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== ymd) return ymd;
  return `${DAY_NAMES[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// WIB wall-clock parts ("2026-12-07", "08:30") to the UTC instant.
export function fromWib(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2})[:.](\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [, y, mo, da] = d.map(Number) as [number, number, number, number];
  const [, h, mi] = t.map(Number) as [number, number, number];
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59) return null;
  const utc = Date.UTC(y, mo - 1, da, h, mi) - WIB_OFFSET_MS;
  const result = new Date(utc);
  return jakartaDate(result) === date ? result : null; // rejects 31 Feb and similar
}

// WIB wall-clock parts of an instant, for form fields.
export const toWibParts = (instant: Date) => {
  const w = wib(instant);
  return {
    date: w.toISOString().slice(0, 10),
    time: `${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}`,
  };
};
