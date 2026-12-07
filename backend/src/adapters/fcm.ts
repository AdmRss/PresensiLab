import type { Messaging } from 'firebase-admin/messaging';

// FCM through the Admin SDK (A-003, BR-014). Sent after commit only; failures are reported to
// the caller and logged there, never retried (D-025). Tokens are never logged.

export type PushMessage = { title: string; body: string; data: Record<string, string> };
// `invalidTokens`: tokens FCM says will never work again; the caller removes them.
export type PushResult = { sent: number; failed: number; invalidTokens: string[] };

export interface PushGateway {
  send(input: PushMessage & { tokens: string[] }): Promise<PushResult>;
}

// The Android channel the app creates before asking for permission (mobile/src/features/push).
export const ANDROID_CHANNEL_ID = 'default';
const MULTICAST_LIMIT = 500;
const INVALID_TOKEN_CODES = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

export const isInvalidTokenCode = (code: string | undefined) => code !== undefined && INVALID_TOKEN_CODES.has(code);

export function fcmGateway(messaging: () => Messaging): PushGateway {
  return {
    async send({ tokens, title, body, data }) {
      const result: PushResult = { sent: 0, failed: 0, invalidTokens: [] };
      for (let i = 0; i < tokens.length; i += MULTICAST_LIMIT) {
        const batch = tokens.slice(i, i + MULTICAST_LIMIT);
        // A `notification` block so Android shows it while the app is in the background or
        // closed; `data` carries only what the app needs to open the right screen.
        const response = await messaging().sendEachForMulticast({
          tokens: batch,
          notification: { title, body },
          data,
          android: { priority: 'high', notification: { channelId: ANDROID_CHANNEL_ID } },
        });
        response.responses.forEach((r, index) => {
          if (r.success) {
            result.sent += 1;
            return;
          }
          result.failed += 1;
          const token = batch[index];
          if (token && isInvalidTokenCode(r.error?.code)) result.invalidTokens.push(token);
        });
      }
      return result;
    },
  };
}
