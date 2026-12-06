import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { Button } from '@/components/Button';
import { ReceiptStrip } from '@/components/ReceiptStrip';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatRupiah } from '@/features/labs/format';
import { FineSheet } from '@/features/payments/FineSheet';
import { useMyFines } from '@/features/sessions/hooks';
import { formatDate } from '@/lib/time';
import { colors, spacing, typography } from '@/theme/tokens';

// FIN-001/002, PAY-001: own fines as ReceiptStrips; tap one for the detail sheet with
// "Bayar" / "Cek status". Statuses come from committed documents only (listeners).
export default function TagihanScreen() {
  const { user } = useAuth();
  const fines = useMyFines(user?.uid);
  const [openId, setOpenId] = useState<string | null>(null);
  const unpaid = fines.data.filter((f) => f.status === 'unpaid');
  const total = unpaid.reduce((sum, f) => sum + f.amountIdr, 0);
  const open = fines.data.find((f) => f.id === openId) ?? null;

  return (
    <Screen header={<AppBar title="Tagihan" subtitle="DENDA" back />}>
      {fines.loading ? <Skeleton rows={3} /> : null}
      {fines.error ? (
        <Banner variant="error" text="Tagihan tidak bisa dimuat. Periksa koneksi." />
      ) : null}
      {!fines.loading && !fines.error && fines.data.length === 0 ? (
        <EmptyState title="Tidak ada denda" text="Denda keterlambatan akan muncul di sini." />
      ) : null}
      {unpaid.length > 0 ? (
        <View style={styles.total}>
          <Text style={[typography.labelMd, styles.secondary]}>TOTAL BELUM DIBAYAR</Text>
          <Text style={[typography.monoLg, styles.ink]}>{formatRupiah(total)}</Text>
        </View>
      ) : null}
      {fines.data.map((f) => (
        <ReceiptStrip
          key={f.id}
          onPress={() => setOpenId(f.id)}
          accessibilityLabel={`Denda ${f.sessionTitle}, ${formatRupiah(f.amountIdr)}`}
        >
          <View style={styles.stripHead}>
            <Text style={[typography.labelLg, styles.ink, styles.flex]}>{f.sessionTitle}</Text>
            <StatusChip kind="fine" status={f.status} />
          </View>
          <Text style={[typography.monoMd, styles.ink]}>{formatRupiah(f.amountIdr)}</Text>
          {f.sessionStartAt ? (
            <Text style={[typography.monoSm, styles.secondary]}>{formatDate(f.sessionStartAt)}</Text>
          ) : null}
        </ReceiptStrip>
      ))}
      <Button
        variant="text"
        label="Riwayat pembayaran"
        onPress={() => router.push('/pembayaran' as Href)}
      />
      {open ? <FineSheet fine={open} onClose={() => setOpenId(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  total: { gap: spacing.xs },
  stripHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
