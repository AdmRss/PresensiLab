import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { initializeProfileSchema } from './schemas';
import { initializeProfile } from './service';

export function profileRoutes(deps: AppDeps) {
  const router = Router();

  router.post('/profiles/initialize', async (req, res) => {
    const input = parseBody(initializeProfileSchema, req.body);
    const profile = await initializeProfile(deps.db(), getActor(req), input);
    res.status(200).json({ data: profile });
  });

  return router;
}
