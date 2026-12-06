import express, { Router } from 'express';

import { z } from 'zod';

import type { AppDeps } from '../../lib/deps';
import { AppError } from '../../lib/errors';
import { getActor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { checkStatus, checkout, handleCallback, type PaymentContext } from './service';

const emptyBody = z.strictObject({});

const context = (deps: AppDeps): PaymentContext => ({
  db: deps.db(),
  clock: deps.clock,
  gateway: deps.payments(),
  publicBaseUrl: deps.publicBaseUrl,
  events: deps.events,
});

export function paymentRoutes(deps: AppDeps) {
  const router = Router();

  router.post('/fines/:fineId/checkout', async (req, res) => {
    parseBody(emptyBody, req.body);
    const actor = getActor(req);
    if (!actor.email) throw new AppError(422, 'EMAIL_REQUIRED', 'Account has no email');
    res.json({ data: await checkout(context(deps), actor, req.params.fineId, actor.email) });
  });

  router.post('/fines/:fineId/check-status', async (req, res) => {
    parseBody(emptyBody, req.body);
    res.json({ data: await checkStatus(context(deps), getActor(req), req.params.fineId) });
  });

  return router;
}

// Public (no Firebase token): Duitku posts application/x-www-form-urlencoded (D-029). The
// acknowledgement (HTTP 200, empty body, as in Duitku's official example) is sent only after
// the settlement transaction has committed; a rejected callback gets HTTP 400.
export function duitkuWebhook(deps: AppDeps) {
  const router = Router();
  router.post('/api/v1/webhooks/duitku', express.urlencoded({ extended: false, limit: '20kb' }), async (req, res) => {
    const ok = await handleCallback(context(deps), (req.body ?? {}) as Record<string, unknown>);
    if (ok) res.status(200).end();
    else res.status(400).json({ error: { code: 'CALLBACK_REJECTED', message: 'Callback rejected' } });
  });

  // Browser return after paying: informational only, never settles anything (PAY-003-AC06).
  router.get('/payments/return', (_req, res) => {
    res
      .type('html')
      .send(
        '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PresensiLab</title><body style="font-family:sans-serif;padding:24px"><h1>Kembali ke aplikasi</h1><p>Status pembayaran dicatat setelah Duitku mengonfirmasi. Buka PresensiLab dan lihat Tagihan, atau ketuk "Cek status".</p></body></html>',
      );
  });
  return router;
}
