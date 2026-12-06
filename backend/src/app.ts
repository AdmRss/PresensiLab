import express from 'express';

import { systemClock } from './lib/clock';
import { loadConfig } from './lib/config';
import type { AppDeps } from './lib/deps';
import { getAdmin } from './lib/firebaseAdmin';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFound } from './middleware/errors';
import { labRoutes } from './modules/labs/routes';
import { membershipRoutes } from './modules/memberships/routes';
import { profileRoutes } from './modules/profiles/routes';

const defaultDeps = (): AppDeps => ({
  db: () => getAdmin(loadConfig()).db,
  auth: () => getAdmin(loadConfig()).auth,
  clock: systemClock,
});

export function createApp(overrides: Partial<AppDeps> = {}) {
  const deps: AppDeps = { ...defaultDeps(), ...overrides };
  const app = express();
  app.disable('x-powered-by');

  // Liveness only (ENV-001); no Firebase or dependency checks, so Render can wake the service cheaply.
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Every /api/v1 command requires a verified Firebase ID token (docs/API_CONTRACTS.md).
  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));
  api.use(requireAuth(deps.auth));
  api.use(profileRoutes(deps));
  api.use(labRoutes(deps));
  api.use(membershipRoutes(deps));
  app.use('/api/v1', api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
