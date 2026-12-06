import express from 'express';

import { openAiCompatibleAnalyzer } from './adapters/ai';
import { duitkuGateway } from './adapters/duitku';
import { runInBackground } from './lib/background';
import { systemClock } from './lib/clock';
import { loadConfig, type Config } from './lib/config';
import type { AppDeps } from './lib/deps';
import { noopEvents } from './lib/events';
import { getAdmin } from './lib/firebaseAdmin';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFound } from './middleware/errors';
import { attendanceRoutes } from './modules/attendance/routes';
import { labRoutes } from './modules/labs/routes';
import { leaveRoutes } from './modules/leave/routes';
import { membershipRoutes } from './modules/memberships/routes';
import { duitkuWebhook, paymentRoutes } from './modules/payments/routes';
import { profileRoutes } from './modules/profiles/routes';
import { sessionRoutes } from './modules/sessions/routes';

// Real adapters only, built from configuration; absent configuration means "not available"
// (never a mock: mocks are injected by tests alone, CLAUDE.md).
const analyzerFrom = (config: Config) =>
  config.AI_BASE_URL && config.AI_API_KEY
    ? openAiCompatibleAnalyzer({ baseUrl: config.AI_BASE_URL, apiKey: config.AI_API_KEY, model: config.AI_MODEL })
    : null;
const gatewayFrom = (config: Config) =>
  config.DUITKU_MERCHANT_CODE && config.DUITKU_API_KEY
    ? duitkuGateway({ merchantCode: config.DUITKU_MERCHANT_CODE, apiKey: config.DUITKU_API_KEY })
    : null;

const defaultDeps = (): AppDeps => {
  const config = loadConfig();
  const analyzer = analyzerFrom(config);
  const gateway = gatewayFrom(config);
  return {
    db: () => getAdmin(loadConfig()).db,
    auth: () => getAdmin(loadConfig()).auth,
    clock: systemClock,
    events: noopEvents,
    analyzer: () => analyzer,
    payments: () => gateway,
    background: runInBackground,
    publicBaseUrl: config.PUBLIC_BASE_URL ?? null,
  };
};

export function createApp(overrides: Partial<AppDeps> = {}) {
  const deps: AppDeps = { ...defaultDeps(), ...overrides };
  const app = express();
  app.disable('x-powered-by');

  // Liveness only (ENV-001); no Firebase or dependency checks, so it stays cheap to probe through the ngrok domain (D-027).
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Duitku callback (form-encoded, verified by signature, no Firebase token) and the browser
  // return page; mounted before the authenticated API router.
  app.use(duitkuWebhook(deps));

  // Every /api/v1 command requires a verified Firebase ID token (docs/API_CONTRACTS.md).
  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));
  api.use(requireAuth(deps.auth));
  api.use(profileRoutes(deps));
  api.use(labRoutes(deps));
  api.use(membershipRoutes(deps));
  api.use(sessionRoutes(deps));
  api.use(attendanceRoutes(deps));
  api.use(leaveRoutes(deps));
  api.use(paymentRoutes(deps));
  app.use('/api/v1', api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
