import { AppBar } from '@/components/AppBar';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatRupiah } from '@/features/labs/format';
import { useMyPayments } from '@/features/payments/hooks';
import { paymentHistory } from '@/features/payments/types';
import { useMyFines } from '@/features/sessions/hooks';
import { formatDate, formatTime } from '@/lib/time';

const shortDate = (d: Date) => formatDate(d).split(' · ')[1] ?? formatDate(d);

// Riwayat pembayaran (PAY-004): session, bill date, amount, transaction time and status per
// attempt, from the owner's committed payment documents.
export default function RiwayatPembayaranScreen() {
  const { user } = useAuth();
  const payments = useMyPayments(user?.uid);
  const fines = useMyFines(user?.uid);
  const rows = paymentHistory(payments.data, fines.data);

  return (
    <Screen header={<AppBar title="Riwayat pembayaran" subtitle="PEMBAYARAN" back />}>
      {payments.loading ? <Skeleton rows={3} /> : null}
      {payments.error ? (
        <Banner variant="error" text="Riwayat pembayaran tidak bisa dimuat. Periksa koneksi." />
      ) : null}
      {!payments.loading && !payments.error && rows.length === 0 ? (
        <EmptyState title="Belum ada pembayaran" text="Pembayaran denda melalui Duitku akan muncul di sini." />
      ) : null}
      {rows.length > 0 ? (
        <ListContainer>
          {rows.map((r) => (
            <ListRow
              key={r.id}
              title={r.sessionTitle}
              subtitle={[
                r.billDate ? `Tagihan ${shortDate(r.billDate)}` : null,
                formatRupiah(r.amountIdr),
                r.transactionAt
                  ? `Transaksi ${shortDate(r.transactionAt)} ${formatTime(r.transactionAt)} WIB`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              right={<StatusChip kind="payment" status={r.state} />}
            />
          ))}
        </ListContainer>
      ) : null}
    </Screen>
  );
}
