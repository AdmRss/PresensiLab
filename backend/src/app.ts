import express from 'express';

import { openAiCompatibleAnalyzer } from './adapters/ai';
import { duitkuGateway } from './adapters/duitku';
import { fcmGateway } from './adapters/fcm';
import { runInBackground } from './lib/background';
import { systemClock } from './lib/clock';
import { loadConfig, type Config } from './lib/config';
import type { AppDeps } from './lib/deps';
import { getAdmin } from './lib/firebaseAdmin';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFound } from './middleware/errors';
import { attendanceRoutes } from './modules/attendance/routes';
import { deviceRoutes } from './modules/devices/routes';
import { importRoutes } from './modules/imports/routes';
import { labRoutes } from './modules/labs/routes';
import { leaveRoutes } from './modules/leave/routes';
import { membershipRoutes } from './modules/memberships/routes';
import { duitkuWebhook, paymentRoutes } from './modules/payments/routes';
import { profileRoutes } from './modules/profiles/routes';
import { createPushEvents } from './modules/push/events';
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

// FCM needs the real project's Admin credentials; the emulators have no FCM.
const pushFrom = (config: Config) =>
  config.FIRESTORE_EMULATOR_HOST || config.FIREBASE_AUTH_EMULATOR_HOST || !config.FIREBASE_CLIENT_EMAIL || !config.FIREBASE_PRIVATE_KEY
    ? null
    : fcmGateway(() => getAdmin(loadConfig()).messaging);

const defaultDeps = (): Omit<AppDeps, 'events'> => {
  const config = loadConfig();
  const analyzer = analyzerFrom(config);
  const gateway = gatewayFrom(config);
  const push = pushFrom(config);
  return {
    db: () => getAdmin(loadConfig()).db,
    auth: () => getAdmin(loadConfig()).auth,
    clock: systemClock,
    analyzer: () => analyzer,
    payments: () => gateway,
    push: () => push,
    background: runInBackground,
    publicBaseUrl: config.PUBLIC_BASE_URL ?? null,
  };
};

export function createApp(overrides: Partial<AppDeps> = {}) {
  const base = { ...defaultDeps(), ...overrides };
  // Push events read through the same (possibly injected) database and gateway.
  const deps: AppDeps = { ...base, events: overrides.events ?? createPushEvents({ db: base.db, push: base.push }) };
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
  // CSV imports carry up to 500 parsed rows; every other command stays at 100 kB. The first
  // parser that runs marks the body as parsed, so the global one skips /imports bodies.
  api.use('/imports', express.json({ limit: '512kb' }));
  api.use(express.json({ limit: '100kb' }));
  api.use(requireAuth(deps.auth));
  api.use(profileRoutes(deps));
  api.use(labRoutes(deps));
  api.use(membershipRoutes(deps));
  api.use(sessionRoutes(deps));
  api.use(attendanceRoutes(deps));
  api.use(leaveRoutes(deps));
  api.use(paymentRoutes(deps));
  api.use(deviceRoutes(deps));
  api.use(importRoutes(deps));
  app.use('/api/v1', api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
