import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';

import { apiCommand } from '@/lib/api';
import { readEnv } from '@/lib/env';

// NOT-003: notification permission and the FCM device token (A-003: expo-notifications gives
// the native FCM token; the backend sends through the Admin SDK). A denied permission or a
// failed registration never blocks anything: every status stays visible in the app.

// Must match ANDROID_CHANNEL_ID in backend/src/adapters/fcm.ts and app.json defaultChannel.
export const CHANNEL_ID = 'default';
const LOGOUT_TIMEOUT_MS = 5_000;

// The token this app instance registered for the signed-in account (memory only).
let registeredToken: string | null = null;

export type PushPermission = 'granted' | 'denied' | 'blocked';

// On Android 13+ the permission prompt only appears once a channel exists, and the channel must
// exist before the token is requested.
async function ensureChannel() {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Umum',
    importance: AndroidImportance.HIGH,
  });
}

// E2E safety: against the emulators the app must not contact the real project's FCM.
export const pushEnabled = () => !readEnv().useEmulators;

export async function sendToken(token: string) {
  await apiCommand('PUT', '/devices/token', { token, platform: 'android' });
  registeredToken = token;
}

// After sign-in: ask once (only while Android still allows asking), then register the token.
export async function registerDevice(): Promise<PushPermission | 'skipped' | 'failed'> {
  if (!pushEnabled()) return 'skipped';
  try {
    await ensureChannel();
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) return permission.canAskAgain ? 'denied' : 'blocked';
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data === 'string' && data) await sendToken(data);
    return 'granted';
  } catch {
    // No token, codes or payloads in logs.
    console.warn('[push] device registration failed');
    return 'failed';
  }
}

// Before sign-out (NOT-003-AC02): detach this device from the account. Bounded so a slow or
// offline backend never holds up logout; on failure the next account to sign in on this
// device takes the token over.
export async function unregisterDevice() {
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    apiCommand('DELETE', '/devices/token', { token }).catch(() => {
      console.warn('[push] token removal failed');
    }),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, LOGOUT_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
}

export async function readPermission(): Promise<PushPermission> {
  const permission = await Notifications.getPermissionsAsync();
  if (permission.granted) return 'granted';
  return permission.canAskAgain ? 'denied' : 'blocked';
}
