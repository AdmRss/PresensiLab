import type { Messaging } from 'firebase-admin/messaging';
import { describe, expect, it, vi } from 'vitest';

import { ANDROID_CHANNEL_ID, fcmGateway } from '../../src/adapters/fcm';
import { registerTokenSchema, removeTokenSchema } from '../../src/modules/devices/schemas';
import {
  fineCreatedMessage,
  formatWib,
  leaveDecidedMessage,
  paymentExpiredMessage,
  paymentFailedMessage,
  paymentSucceededMessage,
  sessionChangedMessage,
  sessionOpenedMessage,
} from '../../src/modules/push/messages';

// Push payload content (BR-014) and the FCM adapter with a fake Messaging (test-only; never
// delivery evidence).

const session = { id: 'S1', title: 'Praktikum Modul 4', classLabel: 'IF-47-01', startAt: new Date('2026-12-08T01:00:00.000Z') };

describe('push messages', () => {
  it('formats WIB times in Indonesian', () => {
    expect(formatWib(new Date('2026-12-08T01:00:00.000Z'))).toBe('Sel, 8 Des 2026 08.00');
    expect(formatWib(new Date('2026-12-31T17:30:00.000Z'))).toBe('Jum, 1 Jan 2027 00.30');
  });

  it('session pushes name the session and carry only kind + sessionId', () => {
    expect(sessionOpenedMessage(session)).toEqual({
      title: 'Praktikum dibuka',
      body: 'Praktikum Modul 4 · IF-47-01 sudah dibuka. Lakukan presensi sekarang.',
      data: { kind: 'session', sessionId: 'S1' },
    });
    expect(sessionChangedMessage(session)).toEqual({
      title: 'Jadwal praktikum berubah',
      body: 'Praktikum Modul 4 · IF-47-01: Sel, 8 Des 2026 08.00 WIB',
      data: { kind: 'session', sessionId: 'S1' },
    });
  });

  it('owner pushes carry only a kind, never a reason, amount or payment data', () => {
    const messages = [
      leaveDecidedMessage('approved', 'Modul 4'),
      leaveDecidedMessage('rejected', 'Modul 4'),
      fineCreatedMessage('Modul 4'),
      paymentSucceededMessage('Modul 4'),
      paymentFailedMessage('Modul 4'),
      paymentExpiredMessage('Modul 4'),
    ];
    for (const m of messages) {
      expect(Object.keys(m.data)).toEqual(['kind']);
      expect(m.body).toContain('Modul 4');
      expect(`${m.title} ${m.body}`).not.toMatch(/Rp|\d{4,}/);
    }
    expect(messages.map((m) => m.title)).toEqual([
      'Izin disetujui',
      'Izin ditolak',
      'Denda keterlambatan',
      'Pembayaran berhasil',
      'Pembayaran gagal',
      'Tautan pembayaran kedaluwarsa',
    ]);
  });
});

describe('FCM adapter', () => {
  const fakeMessaging = (codeFor: (token: string) => string | null) => {
    const sendEachForMulticast = vi.fn(async (message: { tokens: string[] }) => ({
      responses: message.tokens.map((t) => {
        const code = codeFor(t);
        return code ? { success: false, error: { code } } : { success: true, messageId: 'm' };
      }),
    }));
    return { messaging: { sendEachForMulticast } as unknown as Messaging, sendEachForMulticast };
  };

  it('sends a notification on the app channel and reports only permanently invalid tokens', async () => {
    const { messaging, sendEachForMulticast } = fakeMessaging((t) =>
      t === 'gone' ? 'messaging/registration-token-not-registered' : t === 'bad' ? 'messaging/invalid-registration-token' : t === 'busy' ? 'messaging/internal-error' : null,
    );
    const result = await fcmGateway(() => messaging).send({ tokens: ['ok', 'gone', 'bad', 'busy'], title: 'T', body: 'B', data: { kind: 'fine' } });
    expect(result).toEqual({ sent: 1, failed: 3, invalidTokens: ['gone', 'bad'] });
    expect(sendEachForMulticast).toHaveBeenCalledWith({
      tokens: ['ok', 'gone', 'bad', 'busy'],
      notification: { title: 'T', body: 'B' },
      data: { kind: 'fine' },
      android: { priority: 'high', notification: { channelId: ANDROID_CHANNEL_ID } },
    });
  });

  it('splits large audiences into batches of 500', async () => {
    const { messaging, sendEachForMulticast } = fakeMessaging(() => null);
    const tokens = Array.from({ length: 1201 }, (_, i) => `t${i}`);
    const result = await fcmGateway(() => messaging).send({ tokens, title: 'T', body: 'B', data: {} });
    expect(sendEachForMulticast.mock.calls.map(([m]) => m.tokens.length)).toEqual([500, 500, 201]);
    expect(result.sent).toBe(1201);
  });
});

describe('device token schemas', () => {
  const fcmLike = 'dQw4w9WgXcQ:APA91bH-abc_DEF123456789';
  it('accepts an FCM-shaped token for Android only', () => {
    expect(registerTokenSchema.safeParse({ token: fcmLike, platform: 'android' }).success).toBe(true);
    expect(registerTokenSchema.safeParse({ token: fcmLike, platform: 'ios' }).success).toBe(false);
    expect(removeTokenSchema.safeParse({ token: fcmLike }).success).toBe(true);
  });
  it.each(['short', 'a/b/cccccccccccccccccccc', '__abcdefghijklmnopqrstu__', 'x'.repeat(1025), 'spaces are not allowed here'])('rejects %s', (token) => {
    expect(registerTokenSchema.safeParse({ token, platform: 'android' }).success).toBe(false);
  });
  it('rejects unknown fields such as a claimed uid', () => {
    expect(registerTokenSchema.safeParse({ token: fcmLike, platform: 'android', uid: 'x' }).success).toBe(false);
  });
});
