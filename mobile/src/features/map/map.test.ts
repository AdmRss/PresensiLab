import type { Session } from '@/features/sessions/types';

import { hasActivity, initialView, labActivity, SINGLE_LAB_ZOOM } from './activity';

const T = (hhmm: string) => new Date(`2026-12-08T${hhmm}:00+07:00`);
const session = (id: string, over: Partial<Session> = {}): Session => ({
  id,
  courseId: 'C',
  labId: 'L1',
  title: `Praktikum ${id}`,
  classLabel: 'IF-47-01',
  pertemuan: null,
  startAt: T('08:00'),
  endAt: T('10:00'),
  localDate: '2026-12-08',
  status: 'scheduled',
  archived: false,
  firstOpenedAt: null,
  policySnapshot: null,
  ...over,
});

describe('labActivity (MAP-002)', () => {
  const day = [
    session('pagi', { status: 'closed', startAt: T('07:00'), endAt: T('08:00') }),
    session('buka', { status: 'open', startAt: T('08:00'), endAt: T('10:00') }),
    session('siang', { startAt: T('13:00'), endAt: T('15:00') }),
    session('sore', { startAt: T('15:30'), endAt: T('17:00') }),
    session('lain', { labId: 'L2', startAt: T('09:00'), endAt: T('11:00') }),
    session('arsip', { archived: true, startAt: T('11:00'), endAt: T('12:00') }),
  ];

  it('shows the open session as current and the earliest later one as next', () => {
    const a = labActivity(day, 'L1', T('09:00'));
    expect(a.current.map((s) => s.id)).toEqual(['buka']);
    expect(a.next?.id).toBe('siang');
  });

  it('counts a session whose time has come but is not opened yet as current', () => {
    const a = labActivity(day, 'L1', T('13:05'));
    expect(a.current.map((s) => s.id)).toEqual(['buka', 'siang']); // buka still open (overdue)
    expect(a.next?.id).toBe('sore');
  });

  it('ignores other labs, closed and archived sessions', () => {
    const a = labActivity(day, 'L2', T('12:00'));
    expect(a.current).toEqual([]);
    expect(a.next).toBeNull();
    expect(hasActivity(a)).toBe(false);
    expect(labActivity(day, 'L1', T('10:30')).current.map((s) => s.id)).toEqual(['buka']);
  });

  it('a lab without sessions today has no activity (explicit empty state)', () => {
    expect(hasActivity(labActivity([], 'L1', T('09:00')))).toBe(false);
  });
});

describe('initialView', () => {
  it('centres a single lab at street level', () => {
    expect(initialView([{ latitude: -7.05, longitude: 110.44 }])).toEqual({
      kind: 'center',
      center: [110.44, -7.05],
      zoom: SINGLE_LAB_ZOOM,
    });
  });

  it('fits several labs, with a minimum span for labs on one campus', () => {
    const view = initialView([
      { latitude: -7.05, longitude: 110.44 },
      { latitude: -7.0501, longitude: 110.4401 },
    ]);
    expect(view?.kind).toBe('bounds');
    if (view?.kind !== 'bounds') return;
    const [west, south, east, north] = view.bounds;
    expect(east - west).toBeCloseTo(0.004, 6);
    expect(north - south).toBeCloseTo(0.004, 6);
    expect(west).toBeLessThan(110.44);
    expect(north).toBeGreaterThan(-7.05);
  });

  it('has nothing to show without labs with valid coordinates', () => {
    expect(initialView([])).toBeNull();
    expect(initialView([{ latitude: Number.NaN, longitude: 110 }])).toBeNull();
  });
});
