import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { emitAfterCommit } from '../../lib/events';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { checkInSchema } from './schemas';
import { checkIn } from './service';

export function attendanceRoutes(deps: AppDeps) {
  const router = Router();

  // 201 only after the transaction commits; the app shows the Stamp from this result.
  router.post('/sessions/:sessionId/attendance', async (req, res) => {
    const { location } = parseBody(checkInSchema, req.body);
    const actor = getActor(req);
    const result = await checkIn(deps.db(), deps.clock, actor, req.params.sessionId, location);
    if (result.fine) {
      const event = { fineId: result.fine.id, uid: actor.uid, sessionId: req.params.sessionId };
      emitAfterCommit(() => deps.events.fineCreated(event), 'fineCreated');
    }
    res.status(201).json({ data: result });
  });

  return router;
}
