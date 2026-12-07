// Per-weight imports so only the six weights in DESIGN.md are bundled.
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black/400Regular';
import { DMMono_500Medium } from '@expo-google-fonts/dm-mono/500Medium';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { PushManager } from '@/features/push/PushManager';
import { ScopeProvider, useScope } from '@/features/scope/ScopeProvider';
import { colors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Keys become the font family names; they must match `fonts` in src/theme/tokens.ts.
  const [loaded, error] = useFonts({
    ArchivoBlack_400Regular,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    DMMono_500Medium,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <AuthProvider>
      <ScopeProvider>
        <StatusBar style="dark" />
        <RootStack />
        <PushManager />
      </ScopeProvider>
    </AuthProvider>
  );
}

// Route guards mirror the auth state; index.tsx redirects to the right place. Guards are a UX
// boundary only: data access is enforced by Firestore Rules and the backend.
function RootStack() {
  const { status } = useAuth();
  const { roles } = useScope();
  const ready = status === 'ready';
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Protected guard={status === 'signedOut' || status === 'registering'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'needsProfile'}>
        <Stack.Screen name="complete-profile" />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="praktikan" />
        <Stack.Screen name="presensi/[sessionId]" />
        <Stack.Screen name="bukti/[sessionId]" />
        <Stack.Screen name="tagihan" />
        <Stack.Screen name="pembayaran" />
        <Stack.Screen name="izin" />
        <Stack.Screen name="ajukan-izin" />
        <Stack.Screen name="peta" />
        <Stack.Screen name="riwayat-kegiatan" />
      </Stack.Protected>
      <Stack.Protected guard={ready && roles.includes('asprak')}>
        <Stack.Screen name="asprak" />
      </Stack.Protected>
      <Stack.Protected guard={ready && roles.includes('aslab')}>
        <Stack.Screen name="aslab" />
      </Stack.Protected>
    </Stack>
  );
}
