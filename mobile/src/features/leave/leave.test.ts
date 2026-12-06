import type { Session } from '@/features/sessions/types';

import { aiView, eligibleLeaveSessions } from './types';

const at = (iso: string) => new Date(iso);
const session = (id: string, startIso: string, o: Partial<Session> = {}): Session => ({
  id, courseId: 'c1', labId: 'l1', title: id, classLabel: 'K1', pertemuan: null, startAt: at(startIso),
  endAt: at(startIso), localDate: '2026-12-08', status: 'scheduled', archived: false, firstOpenedAt: null,
  policySnapshot: null, ...o,
});

describe('eligibleLeaveSessions (LEA-001, BR-012)', () => {
  const now = at('2026-12-08T01:00:00Z');
  it('only future, non-archived sessions without a leave or attendance, soonest first', () => {
    const sessions = [
      session('later', '2026-12-09T01:00:00Z'),
      session('soon', '2026-12-08T03:00:00Z'),
      session('started', '2026-12-08T01:00:00Z'), // start == now: cutoff reached
      session('archived', '2026-12-10T01:00:00Z', { archived: true }),
      session('rejected', '2026-12-10T01:00:00Z'),
      session('attended', '2026-12-10T02:00:00Z'),
    ];
    const result = eligibleLeaveSessions(sessions, [{ sessionId: 'rejected' }], [{ sessionId: 'attended' }], now);
    expect(result.map((s) => s.id)).toEqual(['soon', 'later']);
  });
});

describe('aiView (AiResultCard)', () => {
  const now = at('2026-12-08T01:10:00Z');
  it('shows labels only for a completed analysis', () => {
    expect(aiView({ aiStatus: 'completed', category: 'sakit', sentiment: 'netral', updatedAt: now }, now)).toBe('ready');
    expect(aiView({ aiStatus: 'failed', category: null, sentiment: null, updatedAt: now }, now)).toBe('unavailable');
  });
  it('a pending analysis becomes retryable after two minutes', () => {
    const recent = { aiStatus: 'pending' as const, category: null, sentiment: null, updatedAt: at('2026-12-08T01:09:00Z') };
    expect(aiView(recent, now)).toBe('analyzing');
    expect(aiView({ ...recent, updatedAt: at('2026-12-08T01:07:00Z') }, now)).toBe('unavailable');
  });
});
