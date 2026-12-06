import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { emitAfterCommit } from '../../lib/events';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { analyzeLeave } from './analysis';
import { leaveDocRef, leaveDto, toLeave } from './repository';
import { decisionSchema, emptyBodySchema, submitLeaveSchema } from './schemas';
import { decideLeave, markAnalysisRetry, submitLeave } from './service';

export function leaveRoutes(deps: AppDeps) {
  const router = Router();

  // 201 after commit with aiStatus=pending; the analysis runs afterwards and the app sees the
  // result through its listener on the request.
  router.post('/sessions/:sessionId/leave', async (req, res) => {
    const { reason } = parseBody(submitLeaveSchema, req.body);
    const leave = await submitLeave(deps.db(), deps.clock, getActor(req), req.params.sessionId, reason);
    deps.background('leave-ai', () => analyzeLeave(deps.db(), deps.clock, deps.analyzer(), leave.id));
    res.status(201).json({ data: leaveDto(leave) });
  });

  router.post('/leave/:leaveId/decision', async (req, res) => {
    const { decision } = parseBody(decisionSchema, req.body);
    const leave = await decideLeave(deps.db(), deps.clock, getActor(req), req.params.leaveId, decision);
    emitAfterCommit(() => deps.events.leaveDecided({ leaveId: leave.id, uid: leave.uid, sessionId: leave.sessionId, decision }), 'leaveDecided');
    res.json({ data: leaveDto(leave) });
  });

  // Retry: waits for the (time-bounded) analysis and returns the stored outcome.
  router.post('/leave/:leaveId/analyze', async (req, res) => {
    parseBody(emptyBodySchema, req.body);
    const leave = await markAnalysisRetry(deps.db(), deps.clock, getActor(req), req.params.leaveId);
    await analyzeLeave(deps.db(), deps.clock, deps.analyzer(), leave.id);
    res.json({ data: leaveDto(toLeave(await leaveDocRef(deps.db(), leave.id).get())) });
  });

  return router;
}
