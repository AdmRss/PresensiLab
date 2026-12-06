import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { checkInSchema } from './schemas';
import { checkIn } from './service';

export function attendanceRoutes(deps: AppDeps) {
  const router = Router();

  // 201 only after the transaction commits; the app shows the Stamp from this result.
  router.post('/sessions/:sessionId/attendance', async (req, res) => {
    const { location } = parseBody(checkInSchema, req.body);
    res.status(201).json({ data: await checkIn(deps.db(), deps.clock, getActor(req), req.params.sessionId, location) });
  });

  return router;
}
