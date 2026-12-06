import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { archiveLabSchema, createLabSchema, updateLabSchema } from './schemas';
import { archiveLab, createLab, updateLab } from './service';

export function labRoutes(deps: AppDeps) {
  const router = Router();

  router.post('/labs', async (req, res) => {
    const input = parseBody(createLabSchema, req.body);
    res.status(201).json({ data: await createLab(deps.db(), getActor(req), input) });
  });

  router.patch('/labs/:labId', async (req, res) => {
    const input = parseBody(updateLabSchema, req.body);
    res.json({ data: await updateLab(deps.db(), getActor(req), req.params.labId, input) });
  });

  router.post('/labs/:labId/archive', async (req, res) => {
    const { reason } = parseBody(archiveLabSchema, req.body);
    res.json({ data: await archiveLab(deps.db(), getActor(req), req.params.labId, reason) });
  });

  return router;
}
