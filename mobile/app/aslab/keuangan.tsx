import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { ListContainer, ListRow } from '@/components/List';
import { ReceiptStrip } from '@/components/ReceiptStrip';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { collectedFines } from '@/features/dashboard/aggregate';
import { useCoursePaidFinesInPeriod } from '@/features/dashboard/hooks';
import { PeriodBar, usePeriod } from '@/features/dashboard/PeriodBar';
import { formatRupiah } from '@/features/labs/format';
import { useCourseName } from '@/features/labs/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { formatDate, formatTime } from '@/lib/time';
import { colors, typography } from '@/theme/tokens';

// FIN-002 / DASH-002 Aslab Keuangan: fines paid in the chosen period (by paidAt, WIB), each
// counted once, with the name and NIM snapshots stored on the fine (no join).
export default function AslabKeuanganScreen() {
  const { activeCourseId } = useScope();
  const courseName = useCourseName(activeCourseId);
  const period = usePeriod('month');
  const fines = useCoursePaidFinesInPeriod(activeCourseId, period.period);
  const money = collectedFines(fines.data, period.period);

  return (
    <Screen header={<AppBar title="Keuangan" subtitle={courseName ? `DENDA LUNAS · ${courseName}` : 'DENDA LUNAS'} />}>
      <PeriodBar state={period} />
      {fines.error ? <Banner variant="error" text="Data keuangan tidak bisa dimuat. Periksa koneksi." /> : null}
      {fines.loading ? (
        <Skeleton rows={4} />
      ) : (
        <ReceiptStrip accessibilityLabel={`Total denda terkumpul ${formatRupiah(money.total)}`}>
          <Text style={[typography.labelMd, styles.ink]}>TOTAL TERKUMPUL</Text>
          <Text style={[typography.monoLg, styles.ink]}>{formatRupiah(money.total)}</Text>
          <Text style={[typography.monoSm, styles.ink]}>{`${money.count} tagihan lunas`}</Text>
        </ReceiptStrip>
      )}
      {!fines.loading && !fines.error && money.count === 0 ? (
        <EmptyState title="Belum ada denda lunas" text="Tidak ada denda yang dibayar di periode ini." />
      ) : null}
      {money.count > 0 ? (
        <ListContainer>
          {money.list.map((f) => (
            <ListRow
              key={f.id}
              title={f.name || 'Praktikan'}
              subtitle={[
                f.nim ? `NIM ${f.nim}` : null,
                f.sessionTitle,
                formatRupiah(f.amountIdr),
                f.paidAt ? `${formatDate(f.paidAt).split(' · ')[1]} ${formatTime(f.paidAt)} WIB` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              right={<StatusChip kind="fine" status="paid" />}
            />
          ))}
        </ListContainer>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
});
