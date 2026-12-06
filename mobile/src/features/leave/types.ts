import type { AttendanceRecord, Session } from '@/features/sessions/types';

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';
export type AiStatus = 'pending' | 'completed' | 'failed';
export type LeaveCategory = 'sakit' | 'keluarga' | 'akademik' | 'transportasi' | 'lainnya';
export type LeaveSentiment = 'positif' | 'netral' | 'negatif';

export type LeaveRequest = {
  id: string;
  sessionId: string;
  courseId: string;
  labId: string;
  uid: string;
  reason: string;
  status: LeaveStatus;
  aiStatus: AiStatus;
  category: LeaveCategory | null;
  sentiment: LeaveSentiment | null;
  submittedAt: Date | null;
  decidedAt: Date | null;
  updatedAt: Date | null;
  sessionTitle: string;
  sessionStartAt: Date | null;
};

export const REASON_MAX = 500;
// The server allows a retry once an analysis has been pending this long (LEA-002).
export const AI_STALE_MS = 2 * 60 * 1000;

export const categoryLabel: Record<LeaveCategory, string> = {
  sakit: 'SAKIT',
  keluarga: 'KELUARGA',
  akademik: 'AKADEMIK',
  transportasi: 'TRANSPORTASI',
  lainnya: 'LAINNYA',
};
export const sentimentLabel: Record<LeaveSentiment, string> = {
  positif: 'NADA POSITIF',
  netral: 'NADA NETRAL',
  negatif: 'NADA NEGATIF',
};

// Sessions a Praktikan can still request leave for (LEA-001, BR-012): before the scheduled
// start, not archived, and no leave request (any status: no resubmission) or attendance yet.
// The server re-checks everything; this only keeps the picker honest.
export function eligibleLeaveSessions(
  sessions: Session[],
  leaves: Pick<LeaveRequest, 'sessionId'>[],
  attendance: Pick<AttendanceRecord, 'sessionId'>[],
  now: Date,
): Session[] {
  const taken = new Set([...leaves.map((l) => l.sessionId), ...attendance.map((a) => a.sessionId)]);
  return sessions
    .filter((s) => !s.archived && s.startAt.getTime() > now.getTime() && !taken.has(s.id))
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

export type AiView = 'analyzing' | 'unavailable' | 'ready';

// What the AiResultCard shows. A pending analysis older than AI_STALE_MS counts as unavailable
// (the server stopped mid-analysis) so the Asprak can retry.
export function aiView(leave: Pick<LeaveRequest, 'aiStatus' | 'updatedAt' | 'category' | 'sentiment'>, now: Date): AiView {
  if (leave.aiStatus === 'completed' && leave.category && leave.sentiment) return 'ready';
  if (leave.aiStatus === 'pending') {
    const since = leave.updatedAt?.getTime() ?? now.getTime();
    return now.getTime() - since > AI_STALE_MS ? 'unavailable' : 'analyzing';
  }
  return 'unavailable';
}
