import { router, useLocalSearchParams, type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { ReceiptStrip } from '@/components/ReceiptStrip';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { Stamp } from '@/components/Stamp';
import { StatusChip } from '@/components/StatusChip';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatRupiah } from '@/features/labs/format';
import { useMyAttendance, useMyFines } from '@/features/sessions/hooks';
import { formatDate, formatTime } from '@/lib/time';
import { border, colors, radius, spacing, typography } from '@/theme/tokens';

// ATT-003 Bukti presensi. Everything here comes from the committed attendance document
// (listener on attendance/{sessionId}_{uid}); the Stamp is never shown for a local guess.
export default function BuktiScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { user } = useAuth();
  const mine = useMyAttendance(sessionId, user?.uid);
  const fines = useMyFines(user?.uid);
  const record = mine.data;
  const fine = record?.fineId ? fines.data.find((f) => f.id === record.fineId) : undefined;

  const header = <AppBar title="Bukti presensi" subtitle={record?.sessionTitle} back />;
  if (mine.loading) {
    return (
      <Screen header={header}>
        <Skeleton rows={4} />
      </Screen>
    );
  }
  if (mine.error) {
    return (
      <Screen header={header}>
        <Banner variant="error" text="Bukti presensi tidak bisa dimuat. Periksa koneksi." />
      </Screen>
    );
  }
  if (!record) {
    return (
      <Screen header={header}>
        <EmptyState title="Belum ada presensi" text="Presensi untuk sesi ini belum tercatat." />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <View style={styles.card}>
        {record.status === 'excused' ? (
          <View style={styles.center}>
            <StatusChip kind="attendance" status="excused" />
          </View>
        ) : (
          <View style={styles.stamp}>
            <Stamp kind={record.status} />
          </View>
        )}
        <Text style={[typography.headlineMd, styles.ink, styles.text]}>{record.sessionTitle}</Text>
        {record.sessionStartAt ? (
          <Text style={[typography.monoSm, styles.secondary, styles.text]}>
            {formatDate(record.sessionStartAt)}
          </Text>
        ) : null}
        {record.checkedInAt ? (
          <Text style={[typography.monoLg, styles.ink, styles.text]}>
            {formatTime(record.checkedInAt)} WIB
          </Text>
        ) : null}
        <Text style={[typography.bodyMd, styles.secondary, styles.text]}>
          {record.distanceM !== null
            ? `Tercatat di server · jarak ${Math.round(record.distanceM)} m${
                record.accuracyM !== null ? ` · akurasi ±${Math.round(record.accuracyM)} m` : ''
              }`
            : 'Tercatat di server'}
        </Text>
      </View>

      {record.status === 'late' ? (
        fine ? (
          <ReceiptStrip
            onPress={() => router.push('/tagihan' as Href)}
            accessibilityLabel="Lihat tagihan denda"
          >
            <Text style={[typography.labelMd, styles.ink]}>DENDA KETERLAMBATAN</Text>
            <Text style={[typography.monoLg, styles.ink]}>{formatRupiah(fine.amountIdr)}</Text>
            <Text style={[typography.bodyMd, styles.secondary]}>
              Denda {formatRupiah(fine.amountIdr)} dibuat · ketuk untuk melihat tagihan
            </Text>
          </ReceiptStrip>
        ) : fines.loading ? (
          <Skeleton rows={1} />
        ) : null
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  stamp: { paddingVertical: spacing.lg },
  center: { alignItems: 'center', paddingVertical: spacing.md },
  text: { textAlign: 'center' },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
