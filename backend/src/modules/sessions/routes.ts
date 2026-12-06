import { Router } from 'express';

import type { AppDeps } from '../../lib/deps';
import { emitAfterCommit } from '../../lib/events';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { sessionDto, type Session } from './repository';
import { createSessionSchema, emptyBodySchema, reasonBodySchema, updateSessionSchema } from './schemas';
import { archiveSession, closeSession, createSession, openSession, reopenSession, updateSession } from './service';

const eventOf = (s: Session) => ({ sessionId: s.id, labId: s.labId, courseId: s.courseId, title: s.title });

export function sessionRoutes(deps: AppDeps) {
  const router = Router();

  router.post('/sessions', async (req, res) => {
    const input = parseBody(createSessionSchema, req.body);
    const session = await createSession(deps.db(), deps.clock, getActor(req), input);
    res.status(201).json({ data: sessionDto(session) });
  });

  router.patch('/sessions/:sessionId', async (req, res) => {
    const input = parseBody(updateSessionSchema, req.body);
    const session = await updateSession(deps.db(), deps.clock, getActor(req), req.params.sessionId, input);
    emitAfterCommit(() => deps.events.sessionChanged(eventOf(session)), 'sessionChanged');
    res.json({ data: sessionDto(session) });
  });

  router.post('/sessions/:sessionId/archive', async (req, res) => {
    const { reason } = parseBody(reasonBodySchema, req.body);
    res.json({ data: sessionDto(await archiveSession(deps.db(), deps.clock, getActor(req), req.params.sessionId, reason)) });
  });

  router.post('/sessions/:sessionId/open', async (req, res) => {
    parseBody(emptyBodySchema, req.body);
    const { session, firstOpening } = await openSession(deps.db(), deps.clock, getActor(req), req.params.sessionId);
    // Hook for slice 09 (NOT-001): push to the lab's Praktikan after commit, first opening only.
    if (firstOpening) emitAfterCommit(() => deps.events.sessionFirstOpened(eventOf(session)), 'sessionFirstOpened');
    res.json({ data: sessionDto(session) });
  });

  router.post('/sessions/:sessionId/close', async (req, res) => {
    parseBody(emptyBodySchema, req.body);
    res.json({ data: sessionDto(await closeSession(deps.db(), deps.clock, getActor(req), req.params.sessionId)) });
  });

  router.post('/sessions/:sessionId/reopen', async (req, res) => {
    const { reason } = parseBody(reasonBodySchema, req.body);
    res.json({ data: sessionDto(await reopenSession(deps.db(), deps.clock, getActor(req), req.params.sessionId, reason)) });
  });

  return router;
}
