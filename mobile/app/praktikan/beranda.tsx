import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { EmptyState, Skeleton } from '@/components/States';
import { useAuth } from '@/features/auth/AuthProvider';
import { useLab } from '@/features/labs/hooks';
import { useScope, type ScopeDoc } from '@/features/scope/ScopeProvider';
import { colors, typography } from '@/theme/tokens';

// Placeholder Beranda for this slice: greeting and the Praktikan's current lab(s).
export default function BerandaScreen() {
  const { profile } = useAuth();
  const { memberships } = useScope();

  return (
    <Screen header={<AppBar title={`Halo, ${profile?.name ?? ''}`} subtitle="PRAKTIKAN" />}>
      {memberships.length === 0 ? (
        <EmptyState
          title="Belum terdaftar di lab"
          text="Aslab akan mendaftarkanmu ke lab praktikum. Hubungi Aslab mata kuliahmu."
        />
      ) : (
        <>
          <Text style={[typography.titleMd, styles.ink]}>Lab kamu</Text>
          <ListContainer>
            {memberships.map((m) => (
              <MembershipRow key={m.id} membership={m} />
            ))}
          </ListContainer>
          <Text style={[typography.bodyMd, styles.secondary]}>
            Jadwal dan presensi tersedia pada tahap berikutnya.
          </Text>
        </>
      )}
    </Screen>
  );
}

function MembershipRow({ membership }: { membership: ScopeDoc }) {
  const { data: lab, loading } = useLab(membership.labId);
  if (loading) return <Skeleton rows={1} />;
  return (
    <ListRow
      title={lab?.name ?? 'Lab'}
      subtitle={`${membership.courseId} · ${lab?.locationLabel ?? ''}`}
    />
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
