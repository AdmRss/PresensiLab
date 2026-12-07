import { pushData, pushTarget } from './data';

describe('notification taps (NOT-001/002)', () => {
  it('opens the session, Izin saya or Tagihan', () => {
    expect(pushTarget({ kind: 'session', sessionId: 'Dtdfi9AekDAVG398jPWn' })).toEqual({
      pathname: '/presensi/[sessionId]',
      params: { sessionId: 'Dtdfi9AekDAVG398jPWn' },
    });
    expect(pushTarget({ kind: 'leave' })).toBe('/izin');
    expect(pushTarget({ kind: 'fine' })).toBe('/tagihan');
  });

  it('ignores unknown kinds and malformed session IDs', () => {
    expect(pushTarget({})).toBeNull();
    expect(pushTarget({ kind: 'payment' })).toBeNull();
    expect(pushTarget({ kind: 'session' })).toBeNull();
    expect(pushTarget({ kind: 'session', sessionId: '../tagihan' })).toBeNull();
  });

  it('reads FCM data from content.data or the Android remote message', () => {
    expect(pushData({ content: { data: { kind: 'fine' } } })).toEqual({ kind: 'fine' });
    expect(
      pushData({
        content: { data: {} },
        trigger: { type: 'push', remoteMessage: { data: { kind: 'session', sessionId: 'S1' } } },
      }),
    ).toEqual({ kind: 'session', sessionId: 'S1' });
    expect(pushData({ content: { data: null }, trigger: null })).toEqual({});
    expect(pushData({ content: { data: { kind: 'leave', n: 3 } } })).toEqual({ kind: 'leave' });
  });
});
