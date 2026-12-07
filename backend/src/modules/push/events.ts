import type { Firestore } from 'firebase-admin/firestore';

import type { PushGateway, PushMessage } from '../../adapters/fcm';
import type { DomainEvents } from '../../lib/events';
import { removeTokens, tokensForUids } from '../devices/repository';
import { toSession } from '../sessions/repository';
import {
  fineCreatedMessage,
  leaveDecidedMessage,
  paymentExpiredMessage,
  paymentFailedMessage,
  paymentSucceededMessage,
  sessionChangedMessage,
  sessionOpenedMessage,
  type SessionInfo,
} from './messages';
import { labStudentUids } from './recipients';

// NOT-001/002/003 through FCM (A-003, A-009, D-025). Runs after commit through emitAfterCommit:
// a failure is logged and never undoes the business action; there is no retry or outbox (P2).
export function createPushEvents(deps: { db: () => Firestore; push: () => PushGateway | null }): DomainEvents {
  async function sessionInfo(sessionId: string): Promise<SessionInfo | null> {
    const snap = await deps.db().collection('sessions').doc(sessionId).get();
    if (!snap.exists) return null;
    const s = toSession(snap);
    return { id: s.id, title: s.title, classLabel: s.classLabel, startAt: s.startAt };
  }

  // Counts only: tokens and payloads are never logged.
  async function deliver(name: string, uids: string[], message: PushMessage) {
    const gateway = deps.push();
    if (!gateway) {
      console.log(`[push] ${name}: skipped (push not configured)`);
      return;
    }
    const tokens = await tokensForUids(deps.db(), uids);
    if (!tokens.length) {
      console.log(`[push] ${name}: no registered devices`);
      return;
    }
    const result = await gateway.send({ tokens, ...message });
    await removeTokens(deps.db(), result.invalidTokens);
    console.log(`[push] ${name}: ${result.sent} sent, ${result.failed} failed, ${result.invalidTokens.length} invalid token(s) removed`);
  }

  async function toOwner(name: string, uid: string, sessionId: string, build: (title: string) => PushMessage) {
    const session = await sessionInfo(sessionId);
    if (!session) return;
    await deliver(name, [uid], build(session.title));
  }

  return {
    async sessionFirstOpened(event) {
      const session = await sessionInfo(event.sessionId);
      if (!session) return;
      await deliver('sessionFirstOpened', await labStudentUids(deps.db(), event.labId), sessionOpenedMessage(session));
    },
    async sessionChanged(event) {
      const session = await sessionInfo(event.sessionId);
      if (!session) return;
      await deliver('sessionChanged', await labStudentUids(deps.db(), event.labId), sessionChangedMessage(session));
    },
    leaveDecided: (event) => toOwner('leaveDecided', event.uid, event.sessionId, (title) => leaveDecidedMessage(event.decision, title)),
    fineCreated: (event) => toOwner('fineCreated', event.uid, event.sessionId, fineCreatedMessage),
    paymentSucceeded: (event) => toOwner('paymentSucceeded', event.uid, event.sessionId, paymentSucceededMessage),
    paymentFailed: (event) => toOwner('paymentFailed', event.uid, event.sessionId, paymentFailedMessage),
    paymentExpired: (event) => toOwner('paymentExpired', event.uid, event.sessionId, paymentExpiredMessage),
  };
}
