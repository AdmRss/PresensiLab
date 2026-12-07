import { router, useLocalSearchParams, type Href } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { activityHistory, countsLine, sessionsInPeriod } from '@/features/dashboard/aggregate';
import { useCourseAttendanceInPeriod, useCourseMembers, useCourseSessionsInPeriod } from '@/features/dashboard/hooks';
import { PeriodBar, usePeriod } from '@/features/dashboard/PeriodBar';
import type { PeriodKind } from '@/features/dashboard/period';
import { useCourseLabs } from '@/features/labs/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { useNow } from '@/features/sessions/hooks';
import { sessionPhase } from '@/features/sessions/types';
import { formatDate, formatTimeRange } from '@/lib/time';
import { colors, typography } from '@/theme/tokens';

const KINDS: PeriodKind[] = ['day', 'week', 'month'];

// DASH-002 "Riwayat kegiatan": sessions of the period that are over, with attendance counts.
// Opening one shows the read-only Aslab roster (ATT-005).
export default function RiwayatKegiatanScreen() {
  const params = useLocalSearchParams<{ kind?: string; anchor?: string }>();
  const initialKind = KINDS.includes(params.kind as PeriodKind) ? (params.kind as PeriodKind) : 'week';
  const parsedAnchor = params.anchor ? new Date(params.anchor) : null;
  const period = usePeriod(initialKind, parsedAnchor && !Number.isNaN(parsedAnchor.getTime()) ? parsedAnchor : undefined);
  const { activeCourseId } = useScope();
  const now = useNow();
  const labs = useCourseLabs(activeCourseId);
  const members = useCourseMembers(activeCourseId);
  const sessions = useCourseSessionsInPeriod(activeCourseId, period.period);
  const attendance = useCourseAttendanceInPeriod(activeCourseId, period.period);

  const labById = new Map(labs.data.map((l) => [l.id, l]));
  const rows = activityHistory(sessionsInPeriod(sessions.data, period.period), attendance.data, members.data, now);
  const loading = sessions.loading || attendance.loading || members.loading;
  const failed = sessions.error || attendance.error || members.error;

  return (
    <Screen header={<AppBar title="Riwayat kegiatan" subtitle="SESI YANG SUDAH LEWAT" back />}>
      <PeriodBar state={period} />
      {failed ? <Banner variant="error" text="Riwayat tidak bisa dimuat. Periksa koneksi." /> : null}
      {loading ? <Skeleton rows={4} /> : null}
      {!loading && !failed && rows.length === 0 ? (
        <EmptyState title="Belum ada kegiatan" text="Tidak ada sesi yang sudah lewat di periode ini." />
      ) : null}
      {rows.length > 0 ? (
        <ListContainer>
          {rows.map(({ session: s, counts }) => {
            const lab = labById.get(s.labId);
            return (
              <ListRow
                key={s.id}
                title={`${s.title} · ${s.classLabel}`}
                subtitle={`${lab?.name ?? 'Lab'} · ${formatDate(s.startAt)} · ${formatTimeRange(s.startAt, s.endAt)}\n${countsLine(counts)}`}
                right={<StatusChip kind="session" status={sessionPhase(s, now)} viewer="staff" />}
                chevron
                onPress={() => router.push(`/aslab/lab/${s.labId}/sesi/${s.id}` as Href)}
              />
            );
          })}
        </ListContainer>
      ) : null}
      <Text style={[typography.bodyMd, styles.secondary]}>
        Tidak hadir dihitung dari Praktikan lab saat ini yang tidak punya catatan, hanya untuk sesi yang sudah ditutup.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  secondary: { color: colors.textSecondary },
});
