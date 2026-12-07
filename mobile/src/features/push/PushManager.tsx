import * as Notifications from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useScope } from '@/features/scope/ScopeProvider';

import { pushData, pushTarget } from './data';
import { pushEnabled, registerDevice, sendToken } from './registration';

// Foreground notifications are shown too (on Android a silent one would not drop down).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Mounted once in the root layout. Registers the device for the signed-in account, follows
// token refreshes, and opens the right screen when a notification is tapped (cold start
// included: useLastNotificationResponse returns the tap that launched the app).
export function PushManager() {
  const { status, user } = useAuth();
  const { loaded } = useScope();
  const pathname = usePathname();
  const uid = status === 'ready' ? (user?.uid ?? null) : null;

  useEffect(() => {
    if (!uid || !pushEnabled()) return;
    void registerDevice();
    const subscription = Notifications.addPushTokenListener((token) => {
      if (typeof token.data === 'string' && token.data) {
        sendToken(token.data).catch(() => console.warn('[push] token refresh failed'));
      }
    });
    return () => subscription.remove();
  }, [uid]);

  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    // Wait until the entry screen has redirected to the role's home, then open the target.
    if (!response || status !== 'ready' || !loaded || pathname === '/') return;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    void Notifications.clearLastNotificationResponseAsync();
    const target = pushTarget(pushData(response.notification.request));
    if (target) router.push(target);
  }, [response, status, loaded, pathname]);

  return null;
}
