import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { ListContainer, ListRow } from '@/components/List';
import { ReceiptStrip } from '@/components/ReceiptStrip';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatRupiah } from '@/features/labs/format';
import { useMyFines } from '@/features/sessions/hooks';
import { formatDate } from '@/lib/time';
import { colors, typography } from '@/theme/tokens';

// FIN-001 own fines (committed by the check-in transaction). Payment comes in the payments slice.
export default function TagihanScreen() {
  const { user } = useAuth();
  const fines = useMyFines(user?.uid);
  const unpaid = fines.data.filter((f) => f.status === 'unpaid');
  const total = unpaid.reduce((sum, f) => sum + f.amountIdr, 0);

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
        <ReceiptStrip>
          <Text style={[typography.labelMd, styles.ink]}>TOTAL BELUM DIBAYAR</Text>
          <Text style={[typography.monoLg, styles.ink]}>{formatRupiah(total)}</Text>
          <Text style={[typography.bodyMd, styles.secondary]}>
            Pembayaran denda tersedia pada pembaruan berikutnya.
          </Text>
        </ReceiptStrip>
      ) : null}
      {fines.data.length > 0 ? (
        <ListContainer>
          {fines.data.map((f) => (
            <ListRow
              key={f.id}
              title={f.sessionTitle}
              subtitle={[
                f.sessionStartAt ? formatDate(f.sessionStartAt) : null,
                formatRupiah(f.amountIdr),
              ]
                .filter(Boolean)
                .join(' · ')}
              right={<StatusChip kind="fine" status={f.status} />}
            />
          ))}
        </ListContainer>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
