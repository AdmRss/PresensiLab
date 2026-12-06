import { emailError, nimError, normalizeNim, passwordError } from './validation';

describe('auth validation', () => {
  it('upper-cases and trims NIM like the backend', () => {
    expect(normalizeNim(' 1301a-23.4 ')).toBe('1301A-23.4');
    expect(nimError(' 1301a ')).toBeUndefined();
  });

  it('rejects malformed NIM values', () => {
    expect(nimError('')).toBe('NIM wajib diisi.');
    expect(nimError('12')).toBeDefined();
    expect(nimError('13 01')).toBeDefined();
  });

  it('checks email and password shape', () => {
    expect(emailError('a@b.co')).toBeUndefined();
    expect(emailError('bukan-email')).toBeDefined();
    expect(passwordError('12345')).toBeDefined();
    expect(passwordError('123456')).toBeUndefined();
  });
});
