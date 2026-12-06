import { router, type Href } from 'expo-router';

import { AppBar } from '@/components/AppBar';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMyAttendanceList } from '@/features/sessions/hooks';
import { formatDate, formatTime } from '@/lib/time';

// ATT-006 own attendance history (committed records only), newest first.
export default function PraktikanRiwayatScreen() {
  const { user } = useAuth();
  const list = useMyAttendanceList(user?.uid);
  return (
    <Screen header={<AppBar title="Riwayat" subtitle="PRESENSI" />}>
      {list.loading ? <Skeleton rows={4} /> : null}
      {list.error ? (
        <Banner variant="error" text="Riwayat tidak bisa dimuat. Periksa koneksi." />
      ) : null}
      {!list.loading && !list.error && list.data.length === 0 ? (
        <EmptyState title="Belum ada presensi" text="Presensi yang tercatat akan muncul di sini." />
      ) : null}
      {list.data.length > 0 ? (
        <ListContainer>
          {list.data.map((r) => (
            <ListRow
              key={r.id}
              title={r.sessionTitle}
              subtitle={[
                r.sessionStartAt ? formatDate(r.sessionStartAt) : null,
                r.checkedInAt ? `${formatTime(r.checkedInAt)} WIB` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              right={<StatusChip kind="attendance" status={r.status} />}
              chevron
              onPress={() => router.push(`/bukti/${r.sessionId}` as Href)}
            />
          ))}
        </ListContainer>
      ) : null}
    </Screen>
  );
}
