import type { AttendanceRecord, Fine, Session } from '@/features/sessions/types';

import { activityHistory, collectedFines, countsLine, ongoingAndUpcoming, sessionsInPeriod } from './aggregate';
import { inPeriod, periodLabel, periodRange, shiftPeriod } from './period';

const iso = (d: Date) => d.toISOString();

describe('periodRange (Asia/Jakarta, DASH-002-AC03)', () => {
  it('a WIB day runs from 17:00Z to 17:00Z', () => {
    // 2026-12-07 23:59:59 WIB is still Monday 7 Dec; 00:00 WIB is Tuesday.
    const late = periodRange('day', new Date('2026-12-07T16:59:59Z'));
    expect([iso(late.start), iso(late.end)]).toEqual(['2026-12-06T17:00:00.000Z', '2026-12-07T17:00:00.000Z']);
    const next = periodRange('day', new Date('2026-12-07T17:00:00Z'));
    expect(iso(next.start)).toBe('2026-12-07T17:00:00.000Z');
  });

  it('weeks start on Monday 00.00 WIB, also when anchored on Sunday night', () => {
    const sunday = periodRange('week', new Date('2026-12-13T16:30:00Z')); // Sun 13 Dec 23.30 WIB
    expect([iso(sunday.start), iso(sunday.end)]).toEqual(['2026-12-06T17:00:00.000Z', '2026-12-13T17:00:00.000Z']);
    const monday = periodRange('week', new Date('2026-12-13T17:00:00Z')); // Mon 14 Dec 00.00 WIB
    expect(iso(monday.start)).toBe('2026-12-13T17:00:00.000Z');
    expect(periodLabel('week', sunday)).toBe('MINGGU · 7–13 DES 2026');
  });

  it('months start on the 1st 00.00 WIB; December rolls into January', () => {
    const dec = periodRange('month', new Date('2026-11-30T17:00:00Z')); // 1 Dec 00.00 WIB
    expect([iso(dec.start), iso(dec.end)]).toEqual(['2026-11-30T17:00:00.000Z', '2026-12-31T17:00:00.000Z']);
    expect(periodLabel('month', dec)).toBe('DESEMBER 2026');
    const nov = periodRange('month', new Date('2026-11-30T16:59:59Z')); // still 30 Nov WIB
    expect(periodLabel('month', nov)).toBe('NOVEMBER 2026');
    expect(periodLabel('month', periodRange('month', shiftPeriod('month', dec.start, 1)))).toBe('JANUARI 2027');
  });

  it('shifts by whole periods and labels weeks across months and years', () => {
    const anchor = new Date('2026-12-09T03:00:00Z');
    expect(periodLabel('day', periodRange('day', shiftPeriod('day', anchor, -1)))).toBe('SELASA · 8 DES 2026');
    const yearEnd = periodRange('week', new Date('2026-12-30T03:00:00Z'));
    expect(periodLabel('week', yearEnd)).toBe('MINGGU · 28 DES 2026–3 JAN 2027');
    const monthEnd = periodRange('week', shiftPeriod('week', anchor, -2));
    expect(periodLabel('week', monthEnd)).toBe('MINGGU · 23–29 NOV 2026');
    expect(inPeriod(monthEnd.end, monthEnd)).toBe(false);
    expect(inPeriod(monthEnd.start, monthEnd)).toBe(true);
  });
});

const session = (id: string, startIso: string, over: Partial<Session> = {}): Session => {
  const startAt = new Date(startIso);
  return {
    id, courseId: 'C1', labId: 'L1', title: `Modul ${id}`, classLabel: 'IF-01', pertemuan: null,
    startAt, endAt: new Date(startAt.getTime() + 2 * 3600_000), localDate: '', status: 'scheduled',
    archived: false, firstOpenedAt: null, policySnapshot: null, ...over,
  };
};

const fine = (id: string, paidAtIso: string | null, over: Partial<Fine> = {}): Fine => ({
  id, sessionId: 's', courseId: 'C1', labId: 'L1', name: 'Ani', nim: '001', amountIdr: 5000,
  status: paidAtIso ? 'paid' : 'unpaid', activeAttemptId: null, paidAt: paidAtIso ? new Date(paidAtIso) : null,
  sessionTitle: 'Modul 1', sessionStartAt: null, createdAt: null, ...over,
});

describe('dashboard aggregation (DASH-001/002)', () => {
  const week = periodRange('week', new Date('2026-12-09T03:00:00Z')); // 7–13 Dec 2026
  const now = new Date('2026-12-09T03:00:00Z'); // Wed 10.00 WIB

  it('sessions of the period exclude archived ones and those outside the WIB range', () => {
    const list = [
      session('a', '2026-12-06T17:00:00Z'), // Mon 00.00 WIB: in
      session('b', '2026-12-06T16:59:00Z'), // Sun 23.59 WIB: out
      session('c', '2026-12-10T01:00:00Z', { archived: true }),
      session('d', '2026-12-13T16:00:00Z'), // Sun 23.00 WIB: in
    ];
    expect(sessionsInPeriod(list, week).map((s) => s.id)).toEqual(['a', 'd']);
  });

  it('ongoing & upcoming: open sessions (even past end) plus scheduled ones not yet over', () => {
    const period = [
      session('past', '2026-12-08T01:00:00Z'),
      session('open', '2026-12-09T02:00:00Z', { status: 'open' }),
      session('next', '2026-12-10T01:00:00Z'),
      session('closed', '2026-12-09T01:00:00Z', { status: 'closed' }),
    ];
    const overdue = session('overdue', '2026-12-01T01:00:00Z', { status: 'open' });
    expect(ongoingAndUpcoming(period, [overdue, period[1]!], now).map((s) => s.id)).toEqual(['overdue', 'open', 'next']);
  });

  it('history counts attendance per session; absent only for closed sessions', () => {
    const closed = session('s1', '2026-12-07T01:00:00Z', { status: 'closed' });
    const overUnclosed = session('s2', '2026-12-08T01:00:00Z', { status: 'open' });
    const record = (uid: string, status: AttendanceRecord['status'], sessionId = 's1') =>
      ({ id: `${sessionId}_${uid}`, sessionId, uid, status }) as AttendanceRecord;
    const members = [{ uid: 'a', labId: 'L1' }, { uid: 'b', labId: 'L1' }, { uid: 'c', labId: 'L1' }, { uid: 'x', labId: 'L2' }];
    const rows = activityHistory([closed, overUnclosed], [record('a', 'on_time'), record('b', 'late'), record('z', 'excused')], members, now);
    expect(rows.map((r) => r.session.id)).toEqual(['s2', 's1']);
    expect(rows[1]?.counts).toEqual({ onTime: 1, late: 1, excused: 1, absent: 1 });
    expect(rows[0]?.counts.absent).toBeNull();
    expect(countsLine(rows[1]!.counts)).toBe('Hadir 1 · Terlambat 1 · Izin 1 · Tidak hadir 1');
  });

  it('collected fines: paid in the period, each fine counted once, unpaid excluded (DASH-002-AC01/02)', () => {
    const fines = [
      fine('f1', '2026-12-07T02:00:00Z'),
      fine('f1', '2026-12-07T02:00:00Z'), // the same fine twice (e.g. listener overlap)
      fine('f2', '2026-12-13T16:59:59Z', { amountIdr: 10000 }), // Sun 23.59 WIB: in
      fine('f3', '2026-12-13T17:00:00Z'), // next Monday: out
      fine('f4', null), // unpaid
      fine('f5', '2026-12-08T02:00:00Z', { status: 'unpaid' }), // inconsistent data: never counted
    ];
    const out = collectedFines(fines, week);
    expect(out.count).toBe(2);
    expect(out.total).toBe(15000);
    expect(out.list.map((f) => f.id)).toEqual(['f2', 'f1']);
  });
});
