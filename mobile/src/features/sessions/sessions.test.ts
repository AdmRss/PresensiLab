import { isEditable, sessionAction } from './actions';
import { deriveRoster, filterRoster, rosterStats } from './roster';
import { featuredSession, groupByDay, todaysSessions } from './schedule';
import { emptySessionForm, sessionToForm, validateSessionForm } from './sessionForm';
import { seatLabel, sessionPhase, type AttendanceRecord, type Session } from './types';

const at = (iso: string) => new Date(iso);

const session = (overrides: Partial<Session> = {}): Session => ({
  id: 's1',
  courseId: 'c1',
  labId: 'l1',
  title: 'Modul 3',
  classLabel: 'IF-47-01',
  pertemuan: null,
  startAt: at('2026-12-07T01:00:00Z'), // 08.00 WIB
  endAt: at('2026-12-07T03:00:00Z'), // 10.00 WIB
  localDate: '2026-12-07',
  status: 'scheduled',
  archived: false,
  firstOpenedAt: null,
  policySnapshot: null,
  ...overrides,
});

const record = (uid: string, status: AttendanceRecord['status'], name = uid): AttendanceRecord => ({
  id: `s1_${uid}`,
  sessionId: 's1',
  labId: 'l1',
  courseId: 'c1',
  uid,
  name,
  nim: `1300${uid}`,
  status,
  checkedInAt: at('2026-12-07T01:02:00Z'),
  distanceM: 10,
  accuracyM: 8,
  fineId: status === 'late' ? `s1_${uid}` : null,
  sessionTitle: 'Modul 3',
  sessionStartAt: at('2026-12-07T01:00:00Z'),
});

describe('session phase and seat', () => {
  it('shows WAKTU HABIS for an open session past its end', () => {
    expect(sessionPhase(session({ status: 'open' }), at('2026-12-07T02:59:59Z'))).toBe('open');
    expect(sessionPhase(session({ status: 'open' }), at('2026-12-07T03:00:00Z'))).toBe('overdue');
    expect(sessionPhase(session({ status: 'closed' }), at('2026-12-07T02:00:00Z'))).toBe('closed');
  });

  it('uses P{pertemuan} when set, otherwise the class label', () => {
    expect(seatLabel(session({ pertemuan: 8 }))).toBe('P8');
    expect(seatLabel(session())).toBe('IF-47-01');
  });
});

describe('Asprak lifecycle action', () => {
  it('opens from 15 minutes before the start until the end', () => {
    expect(sessionAction(session(), at('2026-12-07T00:44:59Z'))).toEqual({
      kind: 'wait',
      opensAt: at('2026-12-07T00:45:00Z'),
    });
    expect(sessionAction(session(), at('2026-12-07T00:45:00Z'))).toEqual({ kind: 'open' });
    expect(sessionAction(session(), at('2026-12-07T03:00:00Z'))).toEqual({
      kind: 'none',
      reason: 'past',
    });
  });

  it('closes while open, flagged overdue after the end', () => {
    const open = session({ status: 'open' });
    expect(sessionAction(open, at('2026-12-07T02:00:00Z'))).toEqual({
      kind: 'close',
      overdue: false,
    });
    expect(sessionAction(open, at('2026-12-07T04:00:00Z'))).toEqual({
      kind: 'close',
      overdue: true,
    });
  });

  it('reopens only before the end on the same WIB date', () => {
    const closed = session({ status: 'closed' });
    expect(sessionAction(closed, at('2026-12-07T02:00:00Z'))).toEqual({ kind: 'reopen' });
    expect(sessionAction(closed, at('2026-12-07T03:00:00Z'))).toEqual({
      kind: 'none',
      reason: 'finished',
    });
  });

  it('edits only before the first opening and the start', () => {
    expect(isEditable(session(), at('2026-12-07T00:59:00Z'))).toBe(true);
    expect(isEditable(session(), at('2026-12-07T01:00:00Z'))).toBe(false);
    expect(
      isEditable(
        session({ status: 'closed', firstOpenedAt: at('2026-12-07T00:50:00Z') }),
        at('2026-12-07T00:59:00Z'),
      ),
    ).toBe(false);
  });
});

describe('roster', () => {
  const members = [
    { uid: 'a', name: 'Budi', nim: '1301' },
    { uid: 'b', name: 'Ani', nim: '1302' },
    { uid: 'c', name: 'Citra', nim: '1303' },
  ];

  it('derives BELUM while open and TIDAK HADIR after closing', () => {
    const records = [record('a', 'on_time', 'Budi')];
    expect(deriveRoster(members, records, 'open').map((r) => [r.name, r.status])).toEqual([
      ['Ani', 'pending'],
      ['Budi', 'on_time'],
      ['Citra', 'pending'],
    ]);
    expect(rosterStats(deriveRoster(members, records, 'closed'))).toEqual({
      on_time: 1,
      late: 0,
      excused: 0,
      pending: 0,
      absent: 2,
    });
  });

  it('keeps a transferred student who has a record (A-016)', () => {
    const rows = deriveRoster(members, [record('z', 'late', 'Zaki')], 'open');
    expect(rows.map((r) => r.uid)).toContain('z');
    expect(rosterStats(rows).late).toBe(1);
  });

  it('filters by status and searches name or NIM', () => {
    const rows = deriveRoster(members, [record('a', 'late', 'Budi')], 'closed');
    expect(filterRoster(rows, '', 'pending').map((r) => r.uid)).toEqual(['b', 'c']);
    expect(filterRoster(rows, '1303', 'all').map((r) => r.uid)).toEqual(['c']);
    expect(filterRoster(rows, 'bu', 'late').map((r) => r.uid)).toEqual(['a']);
  });
});

describe('schedule helpers', () => {
  const now = at('2026-12-07T00:30:00Z'); // 07.30 WIB
  const earlier = session({
    id: 'old',
    localDate: '2026-12-06',
    startAt: at('2026-12-06T01:00:00Z'),
    endAt: at('2026-12-06T03:00:00Z'),
  });
  const later = session({
    id: 'later',
    startAt: at('2026-12-07T05:00:00Z'),
    endAt: at('2026-12-07T06:00:00Z'),
  });
  const tomorrow = session({
    id: 'tmr',
    localDate: '2026-12-08',
    startAt: at('2026-12-08T01:00:00Z'),
    endAt: at('2026-12-08T03:00:00Z'),
  });

  it('groups upcoming sessions by WIB day', () => {
    const days = groupByDay([tomorrow, later, session(), earlier], now);
    expect(days.map((d) => [d.date, d.sessions.map((s) => s.id)])).toEqual([
      ['2026-12-07', ['s1', 'later']],
      ['2026-12-08', ['tmr']],
    ]);
  });

  it('features an open session first, else the next one', () => {
    expect(featuredSession([later, session()], now)?.id).toBe('s1');
    expect(featuredSession([session(), { ...later, status: 'open' }], now)?.id).toBe('later');
    expect(featuredSession([earlier], now)).toBeNull();
  });

  it("lists today's sessions plus any still open", () => {
    const stillOpen = { ...earlier, status: 'open' as const };
    expect(todaysSessions([tomorrow, later, stillOpen, session()], now).map((s) => s.id)).toEqual([
      'old',
      's1',
      'later',
    ]);
  });
});

describe('session form', () => {
  const now = at('2026-12-06T10:00:00Z');
  const valid = {
    ...emptySessionForm('2026-12-07'),
    title: ' Modul 3 ',
    classLabel: 'IF-47-01',
    pertemuan: '8',
    start: '08:00',
    end: '10:00',
  };

  it('builds UTC fields from WIB wall-clock values', () => {
    expect(validateSessionForm(valid, now).fields).toEqual({
      title: 'Modul 3',
      classLabel: 'IF-47-01',
      pertemuan: 8,
      startAt: '2026-12-07T01:00:00.000Z',
      endAt: '2026-12-07T03:00:00.000Z',
    });
    expect(validateSessionForm({ ...valid, pertemuan: '' }, now).fields?.pertemuan).toBeNull();
  });

  it('rejects bad values with Indonesian messages', () => {
    const { errors, fields } = validateSessionForm(
      { ...valid, title: '', pertemuan: '0', end: '07:00' },
      now,
    );
    expect(fields).toBeUndefined();
    expect(errors).toEqual({
      title: 'Judul sesi wajib diisi.',
      pertemuan: 'Pertemuan 1–100.',
      end: 'Jam selesai harus setelah jam mulai.',
    });
    expect(validateSessionForm({ ...valid, end: '14:01' }, now).errors.end).toBe(
      'Durasi maksimal 6 jam.',
    );
    expect(validateSessionForm(valid, at('2026-12-07T01:00:00Z')).errors.start).toBe(
      'Waktu mulai harus di masa depan.',
    );
  });

  it('prefills the edit form in WIB', () => {
    expect(sessionToForm(session({ pertemuan: 8 }))).toEqual({
      title: 'Modul 3',
      classLabel: 'IF-47-01',
      pertemuan: '8',
      date: '2026-12-07',
      start: '08:00',
      end: '10:00',
    });
  });
});
