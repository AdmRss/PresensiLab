import { describe, expect, it } from 'vitest';

import { assertProductionIntegrations, loadConfig } from '../../src/lib/config';
import { adminAppOptions } from '../../src/lib/firebaseAdmin';

describe('loadConfig', () => {
  it('defaults to port 3000 in development and treats blank values as unset', () => {
    const config = loadConfig({ FIREBASE_PROJECT_ID: '' });
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe('development');
    expect(config.FIREBASE_PROJECT_ID).toBeUndefined();
  });

  it('rejects an invalid port without echoing values', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow('Invalid backend configuration: PORT');
  });
});

describe('adminAppOptions', () => {
  it('refuses to initialize without credentials', () => {
    expect(() => adminAppOptions(loadConfig({}))).toThrow(/credentials missing/);
  });

  it('uses only the project id when the emulators are configured', () => {
    const options = adminAppOptions(
      loadConfig({ FIREBASE_PROJECT_ID: 'demo-presensilab', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080' }),
    );
    expect(options).toEqual({ projectId: 'demo-presensilab' });
  });
});

describe('assertProductionIntegrations (mocks only in tests)', () => {
  const full = {
    NODE_ENV: 'production',
    PUBLIC_BASE_URL: 'https://example.test',
    AI_BASE_URL: 'https://ai.example.test/v1',
    AI_API_KEY: 'k',
    DUITKU_MERCHANT_CODE: 'D1',
    DUITKU_API_KEY: 'k',
  };
  it('production refuses to start without the real AI and Duitku configuration, naming only the keys', () => {
    expect(() => assertProductionIntegrations(loadConfig({ ...full, DUITKU_API_KEY: '' }))).toThrow(/DUITKU_API_KEY/);
    expect(() => assertProductionIntegrations(loadConfig({ ...full, AI_BASE_URL: undefined }))).toThrow(/AI_BASE_URL/);
    expect(() => assertProductionIntegrations(loadConfig(full))).not.toThrow();
  });
  it('development may run without them', () => {
    expect(() => assertProductionIntegrations(loadConfig({ NODE_ENV: 'development' }))).not.toThrow();
  });
});
