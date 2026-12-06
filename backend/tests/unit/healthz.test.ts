import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../src/app';

// Firebase getters that fail loudly: these tests must never touch Firebase.
const noFirebase = {
  db: () => {
    throw new Error('db must not be used');
  },
  auth: () => {
    throw new Error('auth must not be used');
  },
};

describe('GET /healthz', () => {
  it('reports liveness without touching Firebase', async () => {
    const res = await request(createApp(noFirebase)).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('returns the contract error shape for unknown routes', async () => {
    const res = await request(createApp(noFirebase)).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  it('rejects /api/v1 commands without a bearer token before any work', async () => {
    const res = await request(createApp(noFirebase)).post('/api/v1/labs').send({});
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});
