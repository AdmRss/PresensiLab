import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { insertByNimSchema, transferSchema } from './schemas';
import { insertAssistant, insertStudent, transferAssistant, transferStudent } from './service';

export function membershipRoutes(deps: AppDeps) {
  const router = Router();

  router.post('/labs/:labId/students', async (req, res) => {
    const input = parseBody(insertByNimSchema, req.body);
    const out = await insertStudent(deps.db(), getActor(req), req.params.labId, input);
    res.status(out.result === 'created' ? 201 : 200).json({ data: out });
  });

  router.post('/labs/:labId/assistants', async (req, res) => {
    const input = parseBody(insertByNimSchema, req.body);
    const out = await insertAssistant(deps.db(), getActor(req), req.params.labId, input);
    res.status(out.result === 'created' ? 201 : 200).json({ data: out });
  });

  router.post('/memberships/:membershipId/transfer', async (req, res) => {
    const input = parseBody(transferSchema, req.body);
    res.json({ data: await transferStudent(deps.db(), deps.clock, getActor(req), req.params.membershipId, input) });
  });

  // LAB-004 / D-037: Asprak transfer between labs of the same course.
  router.post('/assignments/:assignmentId/transfer', async (req, res) => {
    const input = parseBody(transferSchema, req.body);
    res.json({ data: await transferAssistant(deps.db(), deps.clock, getActor(req), req.params.assignmentId, input) });
  });

  return router;
}
