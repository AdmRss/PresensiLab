import { apiCommand, type CommandOptions } from '@/lib/api';

import type { AiStatus, LeaveCategory, LeaveSentiment, LeaveStatus } from './types';

// Leave commands (docs/API_CONTRACTS.md). The server derives the actor, time and scope.
export type LeaveResult = {
  id: string;
  sessionId: string;
  status: LeaveStatus;
  aiStatus: AiStatus;
  category: LeaveCategory | null;
  sentiment: LeaveSentiment | null;
};

const enc = encodeURIComponent;

export const submitLeave = (options: CommandOptions, sessionId: string, reason: string) =>
  apiCommand<LeaveResult>('POST', `/sessions/${enc(sessionId)}/leave`, { reason }, options);

export const decideLeave = (
  options: CommandOptions,
  leaveId: string,
  decision: 'approved' | 'rejected',
) => apiCommand<LeaveResult>('POST', `/leave/${enc(leaveId)}/decision`, { decision }, options);

export const retryAnalysis = (options: CommandOptions, leaveId: string) =>
  apiCommand<LeaveResult>('POST', `/leave/${enc(leaveId)}/analyze`, {}, options);
