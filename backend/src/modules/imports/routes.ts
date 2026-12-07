import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { notFound } from '../../lib/errors';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { createImportSchema, patchRowSchema, rowIdsSchema } from './schemas';
import { commitImport, createImport, patchRow, recheckImport } from './service';

const JOB_ID = /^[A-Za-z0-9]{1,40}$/;
const ROW_ID = /^\d{1,6}$/;

const jobIdOf = (value: string | undefined) => {
  if (!value || !JOB_ID.test(value)) throw notFound('Import job');
  return value;
};

export function importRoutes(deps: AppDeps) {
  const router = Router();

  router.post('/imports', async (req, res) => {
    const input = parseBody(createImportSchema, req.body);
    res.status(201).json({ data: await createImport(deps.db(), getActor(req), input) });
  });

  router.patch('/imports/:jobId/rows/:rowId', async (req, res) => {
    const jobId = jobIdOf(req.params.jobId);
    if (!ROW_ID.test(req.params.rowId ?? '')) throw notFound('Import row');
    const input = parseBody(patchRowSchema, req.body);
    res.json({ data: await patchRow(deps.db(), getActor(req), jobId, req.params.rowId, input) });
  });

  router.post('/imports/:jobId/recheck', async (req, res) => {
    const input = parseBody(rowIdsSchema, req.body);
    res.json({ data: await recheckImport(deps.db(), getActor(req), jobIdOf(req.params.jobId), input) });
  });

  router.post('/imports/:jobId/commit', async (req, res) => {
    const input = parseBody(rowIdsSchema, req.body);
    res.json({ data: await commitImport(deps.db(), getActor(req), jobIdOf(req.params.jobId), input) });
  });

  return router;
}
