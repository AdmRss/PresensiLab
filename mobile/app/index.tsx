import { Redirect } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Banner, Skeleton } from '@/components/States';
import { useAuth } from '@/features/auth/AuthProvider';
import { useScope } from '@/features/scope/ScopeProvider';

// Entry: sends the user to login, profile completion or their active role's tabs.
export default function Index() {
  const { status, signOut } = useAuth();
  const scope = useScope();

  if (status === 'signedOut' || status === 'registering') return <Redirect href="/login" />;
  if (status === 'needsProfile') return <Redirect href="/complete-profile" />;
  if (status === 'profileError') {
    return (
      <Screen>
        <Banner
          variant="error"
          text="Profil tidak dapat dimuat. Periksa koneksi lalu buka ulang aplikasi."
        />
        <Button variant="secondary" label="Keluar" onPress={signOut} />
      </Screen>
    );
  }
  if (status === 'loading' || !scope.loaded) {
    return (
      <Screen>
        <Skeleton rows={4} />
      </Screen>
    );
  }
  if (scope.activeRole === 'aslab') return <Redirect href="/aslab/dashboard" />;
  if (scope.activeRole === 'asprak') return <Redirect href="/asprak/sesi" />;
  return <Redirect href="/praktikan/beranda" />;
}
