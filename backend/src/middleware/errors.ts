import type { ErrorRequestHandler, RequestHandler } from 'express';

// Error shape per docs/API_CONTRACTS.md §1: { error: { code, message, fieldErrors? } }.
// The app maps `code` to Indonesian text. Never put secrets or private payloads in responses or logs.

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error('Unhandled error:', err instanceof Error ? err.stack : 'non-Error value thrown');
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
};
