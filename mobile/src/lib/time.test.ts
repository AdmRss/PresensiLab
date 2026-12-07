import { formatDate, formatDateLong, formatTime, formatTimeRange, fromWib, jakartaDate, toWibParts } from './time';

describe('WIB time helpers', () => {
  const instant = new Date('2026-12-07T01:05:00Z'); // 08.05 WIB, Monday

  it('formats wall-clock WIB regardless of the device time zone', () => {
    expect(formatTime(instant)).toBe('08.05');
    expect(formatTimeRange(instant, new Date('2026-12-07T03:00:00Z'))).toBe('08.05–10.00 WIB');
    expect(formatDate(instant)).toBe('SENIN · 7 DES 2026');
  });

  it('uses the WIB date across the UTC midnight', () => {
    expect(jakartaDate(new Date('2026-12-06T17:30:00Z'))).toBe('2026-12-07');
    expect(jakartaDate(new Date('2026-12-06T16:59:00Z'))).toBe('2026-12-06');
  });

  it('round-trips WIB form parts', () => {
    const at = fromWib('2026-12-07', '08:05');
    expect(at?.toISOString()).toBe('2026-12-07T01:05:00.000Z');
    expect(toWibParts(at!)).toEqual({ date: '2026-12-07', time: '08:05' });
  });

  it('rejects impossible dates and times', () => {
    expect(fromWib('2026-02-31', '08:00')).toBeNull();
    expect(fromWib('2026-12-07', '24:00')).toBeNull();
    expect(fromWib('7/12/2026', '08:00')).toBeNull();
  });
});

describe('formatDateLong (session form date)', () => {
  it('shows an Indonesian date', () => {
    expect(formatDateLong('2026-12-07')).toBe('Senin, 7 Des 2026');
    expect(formatDateLong('2026-12-13')).toBe('Minggu, 13 Des 2026');
    expect(formatDateLong('2027-01-01')).toBe('Jumat, 1 Jan 2027');
  });

  it('returns unparseable input unchanged', () => {
    expect(formatDateLong('2026-02-31')).toBe('2026-02-31');
    expect(formatDateLong('')).toBe('');
  });
});
