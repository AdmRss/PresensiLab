// Domain events raised AFTER a transaction commits (A-009). Push notifications arrive in
// slice 09: the FCM adapter will implement these, recipients derived from current lab
// memberships. Until then they are no-ops. Failures are logged and never undo the commit.
export type SessionEventPayload = { sessionId: string; labId: string; courseId: string; title: string };

export interface DomainEvents {
  // NOT-001: first opening only; reopen never calls this (BR-008, SES-002-AC04).
  sessionFirstOpened(event: SessionEventPayload): Promise<void>;
  // NOT-001 / BR-007: schedule edits notify the lab's Praktikan.
  sessionChanged(event: SessionEventPayload): Promise<void>;
}

export const noopEvents: DomainEvents = {
  sessionFirstOpened: async () => {},
  sessionChanged: async () => {},
};

// Fire-and-forget after commit; never throws to the caller.
export function emitAfterCommit(send: () => Promise<void>, name: string) {
  send().catch((error: unknown) => {
    console.warn(`[events] ${name} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  });
}
