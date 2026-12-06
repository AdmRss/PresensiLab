import { jakartaDate } from '@/lib/time';

import type { Session } from './types';

// Pure schedule helpers (unit-tested).

// Upcoming sessions from today (WIB) onwards, grouped by WIB date in start order.
export function groupByDay(
  sessions: Session[],
  now: Date,
): { date: string; sessions: Session[] }[] {
  const today = jakartaDate(now);
  const groups = new Map<string, Session[]>();
  for (const s of [...sessions].sort((a, b) => a.startAt.getTime() - b.startAt.getTime())) {
    if (s.localDate < today) continue;
    groups.set(s.localDate, [...(groups.get(s.localDate) ?? []), s]);
  }
  return [...groups].map(([date, list]) => ({ date, sessions: list }));
}

// Beranda's featured session: an open session first, then the next one not yet ended.
export function featuredSession(sessions: Session[], now: Date): Session | null {
  const live = sessions.filter((s) => s.status === 'open');
  if (live.length) return live.sort((a, b) => a.startAt.getTime() - b.startAt.getTime())[0];
  const upcoming = sessions
    .filter((s) => s.status === 'scheduled' && s.endAt.getTime() > now.getTime())
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  return upcoming[0] ?? null;
}

// Asprak Sesi tab: today's sessions plus any session still open from an earlier day.
export function todaysSessions(sessions: Session[], now: Date): Session[] {
  const today = jakartaDate(now);
  return sessions
    .filter((s) => s.localDate === today || s.status === 'open')
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}
