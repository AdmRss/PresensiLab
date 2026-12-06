import { parseEnv, type RawEnv } from './env';

const complete: RawEnv = {
  EXPO_PUBLIC_FIREBASE_API_KEY: 'test-api-key',
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: 'demo-presensilab.firebaseapp.com',
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'demo-presensilab',
  EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: 'demo-presensilab.appspot.com',
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '000000000000',
  EXPO_PUBLIC_FIREBASE_APP_ID: '1:000000000000:web:0000000000000000',
  EXPO_PUBLIC_API_BASE_URL: 'http://10.0.2.2:3000',
};

describe('parseEnv', () => {
  it('accepts a complete configuration with emulators off by default', () => {
    const env = parseEnv(complete);
    expect(env.firebase.projectId).toBe('demo-presensilab');
    expect(env.useEmulators).toBe(false);
    expect(env.emulatorHost).toBe('10.0.2.2');
  });

  it('enables emulators only for the exact value "true"', () => {
    expect(parseEnv({ ...complete, EXPO_PUBLIC_USE_FIREBASE_EMULATORS: 'true' }).useEmulators).toBe(true);
    expect(parseEnv({ ...complete, EXPO_PUBLIC_USE_FIREBASE_EMULATORS: '1' }).useEmulators).toBe(false);
  });

  it('rejects missing Firebase values and names the field', () => {
    expect(() => parseEnv({ ...complete, EXPO_PUBLIC_FIREBASE_APP_ID: undefined })).toThrow(/firebase\.appId/);
  });

  it('rejects an invalid API base URL', () => {
    expect(() => parseEnv({ ...complete, EXPO_PUBLIC_API_BASE_URL: 'not a url' })).toThrow(/apiBaseUrl/);
  });
});
