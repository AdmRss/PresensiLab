// Domain events raised AFTER a transaction commits (A-009, D-025). modules/push implements them
// with FCM; recipients come from current memberships and the record's owner. Failures are
// logged and never undo the commit. Payloads never carry leave reasons or payment data (BR-014).
export type SessionEventPayload = { sessionId: string; labId: string; courseId: string; title: string };
export type LeaveDecidedPayload = { leaveId: string; uid: string; sessionId: string; decision: 'approved' | 'rejected' };
export type FinePayload = { fineId: string; uid: string; sessionId: string };

export interface DomainEvents {
  // NOT-001: first opening only; reopen never calls this (BR-008, SES-002-AC04).
  sessionFirstOpened(event: SessionEventPayload): Promise<void>;
  // NOT-001 / BR-007: schedule edits notify the lab's Praktikan.
  sessionChanged(event: SessionEventPayload): Promise<void>;
  // NOT-002: leave decision to the request owner.
  leaveDecided(event: LeaveDecidedPayload): Promise<void>;
  // NOT-002: new fine, payment success and payment failure to the bill owner.
  fineCreated(event: FinePayload): Promise<void>;
  paymentSucceeded(event: FinePayload): Promise<void>;
  paymentFailed(event: FinePayload): Promise<void>;
  // NOT-002 "action required" (owner decision 2026-12-07): the checkout link expired unpaid.
  paymentExpired(event: FinePayload): Promise<void>;
}

export const noopEvents: DomainEvents = {
  sessionFirstOpened: async () => {},
  sessionChanged: async () => {},
  leaveDecided: async () => {},
  fineCreated: async () => {},
  paymentSucceeded: async () => {},
  paymentFailed: async () => {},
  paymentExpired: async () => {},
};

// Fire-and-forget after commit; never throws to the caller.
export function emitAfterCommit(send: () => Promise<void>, name: string) {
  send().catch((error: unknown) => {
    console.warn(`[events] ${name} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  });
}
