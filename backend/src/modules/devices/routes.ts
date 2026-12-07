import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { registerTokenSchema, removeTokenSchema } from './schemas';
import { registerToken, removeToken } from './service';

// PUT/DELETE /devices/token (API_CONTRACTS §2, NOT-003).
export function deviceRoutes(deps: AppDeps) {
  const router = Router();

  router.put('/devices/token', async (req, res) => {
    const { token, platform } = parseBody(registerTokenSchema, req.body);
    await registerToken(deps.db(), getActor(req), token, platform);
    res.json({ data: { registered: true } });
  });

  router.delete('/devices/token', async (req, res) => {
    const { token } = parseBody(removeTokenSchema, req.body);
    await removeToken(deps.db(), getActor(req), token);
    res.json({ data: { removed: true } });
  });

  return router;
}
