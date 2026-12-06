import type { AttendanceRecord, SessionPhase } from './types';

// ATT-004 roster (A-016): current active members of the lab plus anyone with a record for the
// session. Absence is derived at read time (A-012): no record while open is BELUM, after
// closing it is TIDAK HADIR.

export type RosterStatus = 'on_time' | 'late' | 'excused' | 'pending' | 'absent';
export type RosterRow = {
  uid: string;
  name: string;
  nim: string;
  status: RosterStatus;
  checkedInAt: Date | null;
};
export type RosterMember = { uid: string; name: string; nim: string };
export type RosterStats = {
  on_time: number;
  late: number;
  excused: number;
  pending: number;
  absent: number;
};

export function deriveRoster(
  members: RosterMember[],
  records: AttendanceRecord[],
  phase: SessionPhase,
): RosterRow[] {
  const missing: RosterStatus = phase === 'closed' ? 'absent' : 'pending';
  const byUid = new Map(records.map((r) => [r.uid, r]));
  const rows: RosterRow[] = members.map((m) => {
    const record = byUid.get(m.uid);
    return {
      uid: m.uid,
      name: m.name,
      nim: m.nim,
      status: record ? record.status : missing,
      checkedInAt: record?.checkedInAt ?? null,
    };
  });
  const memberUids = new Set(members.map((m) => m.uid));
  for (const r of records) {
    if (!memberUids.has(r.uid)) {
      rows.push({
        uid: r.uid,
        name: r.name,
        nim: r.nim,
        status: r.status,
        checkedInAt: r.checkedInAt,
      });
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export function rosterStats(rows: RosterRow[]): RosterStats {
  const stats: RosterStats = { on_time: 0, late: 0, excused: 0, pending: 0, absent: 0 };
  for (const row of rows) stats[row.status] += 1;
  return stats;
}

export function filterRoster(
  rows: RosterRow[],
  search: string,
  filter: RosterStatus | 'all',
): RosterRow[] {
  const q = search.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (filter === 'all' ||
        r.status === filter ||
        (filter === 'pending' && r.status === 'absent')) &&
      (!q || r.name.toLowerCase().includes(q) || r.nim.toLowerCase().includes(q)),
  );
}
