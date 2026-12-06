import { jakartaDate } from '@/lib/time';

import { sessionPhase, type Session } from './types';

export const OPEN_EARLY_MS = 15 * 60 * 1000;

export type SessionAction =
  | { kind: 'open' }
  | { kind: 'wait'; opensAt: Date } // too early to open
  | { kind: 'close'; overdue: boolean }
  | { kind: 'reopen' }
  | { kind: 'none'; reason: 'past' | 'finished' };

// Which lifecycle action the Asprak sees (mirrors the backend rules; the server re-checks):
// open from start−15 min until end; close while open (also after end, "WAKTU HABIS");
// reopen a closed session on the same WIB date before its end.
export function sessionAction(s: Session, now: Date): SessionAction {
  const phase = sessionPhase(s, now);
  const t = now.getTime();
  if (phase === 'open' || phase === 'overdue')
    return { kind: 'close', overdue: phase === 'overdue' };
  if (phase === 'scheduled') {
    if (t >= s.endAt.getTime()) return { kind: 'none', reason: 'past' };
    const opensAt = new Date(s.startAt.getTime() - OPEN_EARLY_MS);
    return t >= opensAt.getTime() ? { kind: 'open' } : { kind: 'wait', opensAt };
  }
  if (t < s.endAt.getTime() && jakartaDate(now) === s.localDate) return { kind: 'reopen' };
  return { kind: 'none', reason: 'finished' };
}

// Editable (time, title) only before the first opening and before the start.
export const isEditable = (s: Session, now: Date) =>
  s.status === 'scheduled' && !s.firstOpenedAt && s.startAt.getTime() > now.getTime();
