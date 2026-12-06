import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { Banner } from '@/components/States';
import { Stamp } from '@/components/Stamp';
import { StatusChip } from '@/components/StatusChip';
import { formatRupiah } from '@/features/labs/format';
import { useNow } from '@/features/sessions/hooks';
import type { Fine } from '@/features/sessions/types';
import { useCommand } from '@/lib/useCommand';
import { formatDate, formatTime } from '@/lib/time';
import { colors, spacing, typography } from '@/theme/tokens';

import { checkFineStatus, checkoutFine } from './api';
import { usePayment } from './hooks';
import { canPay } from './types';

type Notice = 'opened' | 'creating' | 'no-attempt' | 'browser-failed' | null;

// Tagihan detail (PAY-001..005). "Bayar" asks the server for a checkout (it reuses a pending
// attempt) and opens Duitku's hosted page in the system browser. LUNAS appears only from the
// committed fine document (listener), never from the browser redirect or a button press.
export function FineSheet({ fine, onClose }: { fine: Fine; onClose: () => void }) {
  const attempt = usePayment(fine.activeAttemptId);
  const now = useNow(30_000);
  const pay = useCommand(checkoutFine);
  const check = useCommand(checkFineStatus);
  const [notice, setNotice] = useState<Notice>(null);
  const busy = pay.running || check.running;
  const paid = fine.status === 'paid';
  const current = attempt.data;

  const onPay = async () => {
    check.reset();
    setNotice(null);
    const view = await pay.run(fine.id);
    if (!view?.attempt) return;
    if (view.attempt.state === 'pending' && view.attempt.checkoutUrl) {
      try {
        await Linking.openURL(view.attempt.checkoutUrl);
        setNotice('opened');
      } catch {
        setNotice('browser-failed');
      }
    } else if (view.attempt.state === 'creating') {
      setNotice('creating');
    }
  };

  const onCheck = async () => {
    pay.reset();
    setNotice(null);
    const view = await check.run(fine.id);
    if (view && !view.attempt) setNotice('no-attempt');
  };

  return (
    <BottomSheet
      visible
      title={paid ? 'Denda lunas' : 'Detail tagihan'}
      onClose={onClose}
      dismissable={!busy}
      actions={
        paid ? (
          <Button variant="secondary" label="Tutup" onPress={onClose} />
        ) : (
          <>
            <Button
              label="Bayar"
              onPress={onPay}
              disabled={busy || !canPay(fine, current)}
              loading={pay.running}
            />
            <Button
              variant="secondary"
              label="Cek status"
              onPress={onCheck}
              disabled={busy || !fine.activeAttemptId}
              loading={check.running}
            />
          </>
        )
      }
    >
      {paid ? (
        <View style={styles.stamp}>
          <Stamp kind="paid" />
        </View>
      ) : null}
      <Text style={[typography.monoLg, styles.ink]}>{formatRupiah(fine.amountIdr)}</Text>
      <Row label="Sesi" value={fine.sessionTitle} />
      {fine.sessionStartAt ? <Row label="Tanggal sesi" value={formatDate(fine.sessionStartAt)} mono /> : null}
      {fine.createdAt ? (
        <Row label="Tanggal tagihan" value={`${formatDate(fine.createdAt)} · ${formatTime(fine.createdAt)} WIB`} mono />
      ) : null}
      {paid && fine.paidAt ? (
        <Row label="Dibayar" value={`${formatDate(fine.paidAt)} · ${formatTime(fine.paidAt)} WIB`} mono />
      ) : null}
      <View style={styles.chips}>
        <StatusChip kind="fine" status={fine.status} />
        {current && !paid ? <StatusChip kind="payment" status={current.state} /> : null}
      </View>
      {current?.state === 'pending' && current.expiresAt && !paid ? (
        <Text style={[typography.bodyMd, styles.secondary]}>
          {current.expiresAt > now
            ? `Tautan pembayaran berlaku sampai ${formatTime(current.expiresAt)} WIB.`
            : 'Tautan pembayaran sudah lewat batas. Ketuk Cek status atau Bayar lagi.'}
        </Text>
      ) : null}
      {current?.state === 'failed' || current?.state === 'expired' ? (
        <Text style={[typography.bodyMd, styles.secondary]}>
          Pembayaran sebelumnya {current.state === 'failed' ? 'gagal' : 'kedaluwarsa'}. Ketuk Bayar untuk membuat pembayaran baru.
        </Text>
      ) : null}
      {notice === 'opened' && !paid ? (
        <Banner
          variant="info"
          text="Halaman pembayaran Duitku dibuka di browser. Setelah membayar, kembali ke sini: status LUNAS muncul setelah Duitku mengonfirmasi. Jika belum berubah, ketuk Cek status."
        />
      ) : null}
      {notice === 'creating' ? (
        <Banner variant="warning" text="Pembayaran sedang disiapkan oleh Duitku. Tunggu sebentar lalu ketuk Cek status." />
      ) : null}
      {notice === 'no-attempt' ? (
        <Banner variant="info" text="Belum ada pembayaran untuk denda ini. Ketuk Bayar untuk memulai." />
      ) : null}
      {notice === 'browser-failed' ? (
        <Banner variant="error" text="Browser tidak bisa dibuka. Coba lagi." />
      ) : null}
      <CommandStatus {...pay} onRetry={onPay} />
      <CommandStatus {...check} onRetry={onCheck} />
    </BottomSheet>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[typography.labelMd, styles.secondary]}>{label}</Text>
      <Text style={[mono ? typography.monoMd : typography.bodyLg, styles.ink]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stamp: { paddingVertical: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { gap: 2 },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
