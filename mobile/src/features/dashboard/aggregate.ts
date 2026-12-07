import type { AttendanceRecord, Fine, Session } from '@/features/sessions/types';

import { inPeriod, type Period } from './period';

// DASH-001/002 in-app aggregation over scoped, date-bounded queries (A-021). Pure, so the
// period boundaries and totals are unit-tested.

export type CourseMember = { uid: string; labId: string };

export const sessionsInPeriod = (sessions: Session[], p: Period) =>
  sessions.filter((s) => !s.archived && inPeriod(s.startAt, p)).sort((a, b) => a.startAt.getTime() - b.startAt.getTime());

// "Sesi berlangsung & berikutnya": every open session (also one past its end, shown as WAKTU
// HABIS) plus scheduled sessions of the period that have not ended yet.
export function ongoingAndUpcoming(periodSessions: Session[], liveSessions: Session[], now: Date): Session[] {
  const byId = new Map<string, Session>();
  for (const s of liveSessions) if (!s.archived && s.status === 'open') byId.set(s.id, s);
  for (const s of periodSessions) {
    if (s.status === 'scheduled' && s.endAt.getTime() > now.getTime()) byId.set(s.id, s);
  }
  return [...byId.values()].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

export type AttendanceCounts = { onTime: number; late: number; excused: number; absent: number | null };
export type HistoryRow = { session: Session; counts: AttendanceCounts };

// "Riwayat kegiatan": sessions of the period that are closed or already over, newest first.
// Absent ("tidak hadir") = current members of the lab without a record, for closed sessions
// only (A-012 derives absence at read time; A-016 roster = current members + record holders).
export function activityHistory(
  periodSessions: Session[],
  attendance: AttendanceRecord[],
  members: CourseMember[],
  now: Date,
): HistoryRow[] {
  const bySession = new Map<string, AttendanceRecord[]>();
  for (const r of attendance) bySession.set(r.sessionId, [...(bySession.get(r.sessionId) ?? []), r]);
  return periodSessions
    .filter((s) => s.status === 'closed' || s.endAt.getTime() <= now.getTime())
    .sort((a, b) => b.startAt.getTime() - a.startAt.getTime())
    .map((session) => {
      const records = bySession.get(session.id) ?? [];
      const withRecord = new Set(records.map((r) => r.uid));
      const counts: AttendanceCounts = {
        onTime: records.filter((r) => r.status === 'on_time').length,
        late: records.filter((r) => r.status === 'late').length,
        excused: records.filter((r) => r.status === 'excused').length,
        absent:
          session.status === 'closed'
            ? members.filter((m) => m.labId === session.labId && !withRecord.has(m.uid)).length
            : null,
      };
      return { session, counts };
    });
}

export const countsLine = (c: AttendanceCounts) =>
  [`Hadir ${c.onTime}`, `Terlambat ${c.late}`, `Izin ${c.excused}`, c.absent === null ? null : `Tidak hadir ${c.absent}`]
    .filter(Boolean)
    .join(' · ');

// Denda terkumpul: paid fines whose paidAt is in the period, each fine counted once (a fine
// is settled once; several payment attempts never add up). Unpaid fines never count.
export function collectedFines(fines: Fine[], p: Period) {
  const byId = new Map<string, Fine>();
  for (const f of fines) {
    if (f.status === 'paid' && inPeriod(f.paidAt, p)) byId.set(f.id, f);
  }
  const list = [...byId.values()].sort((a, b) => (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0));
  return { list, count: list.length, total: list.reduce((sum, f) => sum + f.amountIdr, 0) };
}
