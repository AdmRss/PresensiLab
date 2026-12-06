import express from 'express';

import { errorHandler, notFound } from './middleware/errors';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // Liveness only (ENV-001); no Firebase or dependency checks, so Render can wake the service cheaply.
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Feature routers are mounted under /api/v1 as they are built (docs/API_CONTRACTS.md).

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
