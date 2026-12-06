import { AppBar } from '@/components/AppBar';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { formatRupiah } from '@/features/labs/format';
import { useCoursePaidFines } from '@/features/payments/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { formatDate, formatTime } from '@/lib/time';

// FIN-002 Aslab Keuangan: paid fines of the active course, newest first, with the name and NIM
// snapshots stored on each fine (no join). Totals and filters come in slice 10.
export default function AslabKeuanganScreen() {
  const { activeCourseId } = useScope();
  const fines = useCoursePaidFines(activeCourseId);

  return (
    <Screen header={<AppBar title="Keuangan" subtitle={activeCourseId ? `DENDA LUNAS · ${activeCourseId}` : 'DENDA LUNAS'} />}>
      {fines.loading ? <Skeleton rows={4} /> : null}
      {fines.error ? <Banner variant="error" text="Data keuangan tidak bisa dimuat. Periksa koneksi." /> : null}
      {!fines.loading && !fines.error && fines.data.length === 0 ? (
        <EmptyState title="Belum ada denda lunas" text="Denda yang dibayar melalui Duitku akan muncul di sini." />
      ) : null}
      {fines.data.length > 0 ? (
        <ListContainer>
          {fines.data.map((f) => (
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
