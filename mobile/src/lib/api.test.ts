import { ApiError, errorCodeFor } from './api';
import { messageFor } from './errorMessages';

// Hoisted above the imports by babel-jest: keeps Firebase and AsyncStorage out of this test.
jest.mock('./firebase', () => ({ getFirebase: jest.fn() }));

describe('errorCodeFor', () => {
  it('uses the backend error code when the body has our error shape', () => {
    expect(errorCodeFor({ error: { code: 'SESSION_NOT_OPEN' } })).toBe('SESSION_NOT_OPEN');
    expect(errorCodeFor({ error: { code: 'INTERNAL' } })).toBe('INTERNAL');
  });

  it('treats any other failed response as unreachable (ngrok offline page, proxy 502/504)', () => {
    expect(errorCodeFor(null)).toBe('NETWORK');
    expect(errorCodeFor({})).toBe('NETWORK');
    expect(errorCodeFor({ error: {} })).toBe('NETWORK');
    expect(errorCodeFor({ error: { code: '' } })).toBe('NETWORK');
  });
});

describe('network failure text', () => {
  const text = 'Tidak dapat terhubung ke server. Periksa koneksi atau coba lagi.';

  it('fetch errors and timeouts both show the connection message', () => {
    expect(messageFor('NETWORK')).toBe(text);
    expect(messageFor('TIMEOUT')).toBe(text);
  });

  it('network errors are retryable', () => {
    expect(new ApiError('NETWORK', 404).retryable).toBe(true);
    expect(new ApiError('TIMEOUT', 0).retryable).toBe(true);
    expect(new ApiError('VALIDATION_FAILED', 400).retryable).toBe(false);
  });
});
