import { router, type Href } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { ReceiptStrip } from '@/components/ReceiptStrip';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatRupiah } from '@/features/labs/format';
import { useLabsById } from '@/features/labs/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { useLabsSessions, useMyFines, useNow } from '@/features/sessions/hooks';
import { PraktikanSessionCard } from '@/features/sessions/PraktikanSessionCard';
import { featuredSession } from '@/features/sessions/schedule';
import { colors, typography } from '@/theme/tokens';

// Praktikan Beranda: the open or next session as a TicketCard, and unpaid fines.
export default function BerandaScreen() {
  const { profile, user } = useAuth();
  const { memberships } = useScope();
  const labIds = memberships.map((m) => m.labId).filter((id): id is string => !!id);
  const sessions = useLabsSessions(labIds);
  const labs = useLabsById(labIds);
  const fines = useMyFines(user?.uid);
  const now = useNow();

  const featured = featuredSession(sessions.data, now);
  const unpaid = fines.data.filter((f) => f.status === 'unpaid');
  const unpaidTotal = unpaid.reduce((sum, f) => sum + f.amountIdr, 0);

  return (
    <Screen header={<AppBar title={`Halo, ${profile?.name ?? ''}`} subtitle="PRAKTIKAN" />}>
      {memberships.length === 0 ? (
        <EmptyState
          title="Belum terdaftar di lab"
          text="Aslab akan mendaftarkanmu ke lab praktikum. Hubungi Aslab mata kuliahmu."
        />
      ) : (
        <>
          <Text style={[typography.titleMd, styles.ink]}>Sesi berikutnya</Text>
          {sessions.loading ? <Skeleton rows={2} height={120} /> : null}
          {sessions.error ? (
            <Banner variant="error" text="Jadwal tidak bisa dimuat. Periksa koneksi." />
          ) : null}
          {!sessions.loading && !sessions.error && !featured ? (
            <EmptyState
              title="Belum ada sesi"
              text="Jadwal sesi dari Asprak akan muncul di sini."
            />
          ) : null}
          {featured ? (
            <PraktikanSessionCard session={featured} lab={labs.data[featured.labId]} now={now} />
          ) : null}
        </>
      )}
      {unpaid.length > 0 ? (
        <ReceiptStrip
          onPress={() => router.push('/tagihan' as Href)}
          accessibilityLabel="Lihat tagihan denda"
        >
          <Text style={[typography.labelMd, styles.ink]}>DENDA BELUM DIBAYAR</Text>
          <Text style={[typography.monoLg, styles.ink]}>{formatRupiah(unpaidTotal)}</Text>
          <Text style={[typography.bodyMd, styles.secondary]}>
            {unpaid.length} denda · ketuk untuk melihat tagihan
          </Text>
        </ReceiptStrip>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
