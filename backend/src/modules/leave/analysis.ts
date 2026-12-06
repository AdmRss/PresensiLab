import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';

import { AnalyzerError, type LeaveAnalyzer } from '../../adapters/ai';
import type { Clock } from '../../lib/clock';
import { leaveDocRef } from './repository';

// LEA-002: runs AFTER the leave request has committed (never inside a transaction). Writes
// the result, or aiStatus=failed on timeout, bad output, error or a missing adapter. Only a
// request still marked `pending` is updated, and the decision fields are never touched.
export async function analyzeLeave(db: Firestore, clock: Clock, analyzer: LeaveAnalyzer | null, leaveId: string) {
  const ref = leaveDocRef(db, leaveId);
  const snap = await ref.get();
  if (!snap.exists || snap.get('aiStatus') !== 'pending') return;
  const reason = String(snap.get('reason') ?? '');

  let update: Record<string, unknown>;
  try {
    if (!analyzer) throw new AnalyzerError('UNAVAILABLE');
    const result = await analyzer.analyze(reason);
    update = {
      aiStatus: 'completed',
      category: result.category,
      sentiment: result.sentiment,
      aiModel: analyzer.model,
      analyzedAt: Timestamp.fromDate(clock.now()),
    };
  } catch (error) {
    const code = error instanceof AnalyzerError ? error.code : 'UNAVAILABLE';
    console.warn(`[leave-ai] ${leaveId}: ${code}`);
    update = { aiStatus: 'failed' };
  }

  await db.runTransaction(async (tx) => {
    const current = await tx.get(ref);
    if (!current.exists || current.get('aiStatus') !== 'pending') return;
    tx.update(ref, { ...update, updatedAt: FieldValue.serverTimestamp() });
  });
}
