import type { Request, RequestHandler } from 'express';
import type { Auth } from 'firebase-admin/auth';

import { unauthenticated } from '../lib/errors';

export type Actor = { uid: string; email: string | null };

const actors = new WeakMap<Request, Actor>();

// Verifies `Authorization: Bearer <Firebase ID token>` and derives the caller's UID.
// Actor identity is never taken from the request body.
export function requireAuth(getAuth: () => Auth): RequestHandler {
  return async (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const match = /^Bearer (.+)$/.exec(header);
    if (!match?.[1]) return next(unauthenticated());
    try {
      const decoded = await getAuth().verifyIdToken(match[1]);
      actors.set(req, { uid: decoded.uid, email: decoded.email ?? null });
      next();
    } catch {
      next(unauthenticated());
    }
  };
}

export function getActor(req: Request): Actor {
  const actor = actors.get(req);
  if (!actor) throw unauthenticated();
  return actor;
}
