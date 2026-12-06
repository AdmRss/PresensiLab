import type { ErrorRequestHandler, RequestHandler } from 'express';

import { AppError } from '../lib/errors';

// Error shape per docs/API_CONTRACTS.md §1: { error: { code, message, fieldErrors? } }.
// The app maps `code` to Indonesian text. Never put secrets or private payloads in responses or logs.

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}) },
    });
    return;
  }
  // Malformed JSON body from express.json().
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Malformed JSON body' } });
    return;
  }
  console.error('Unhandled error:', err instanceof Error ? err.stack : 'non-Error value thrown');
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
};
