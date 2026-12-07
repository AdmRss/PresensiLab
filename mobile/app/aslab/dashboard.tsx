import { router, type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { ListContainer, ListRow } from '@/components/List';
import { ReceiptStrip } from '@/components/ReceiptStrip';
import { Screen } from '@/components/Screen';
import { StatBlock, StatGrid } from '@/components/StatBlock';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { collectedFines, ongoingAndUpcoming, sessionsInPeriod } from '@/features/dashboard/aggregate';
import {
  useCourseLiveSessions,
  useCourseMembers,
  useCoursePaidFinesInPeriod,
  useCourseSessionsInPeriod,
} from '@/features/dashboard/hooks';
import { PeriodBar, usePeriod } from '@/features/dashboard/PeriodBar';
import { periodNoun } from '@/features/dashboard/period';
import { formatRupiah } from '@/features/labs/format';
import { useCourseLabs, useCourseName } from '@/features/labs/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { useNow } from '@/features/sessions/hooks';
import { sessionPhase } from '@/features/sessions/types';
import { formatDate, formatTimeRange } from '@/lib/time';
import { colors, spacing, typography } from '@/theme/tokens';

// DASH-001/002 Aslab dashboard: managed lab and Praktikan counts, sessions of the period,
// live sessions, ongoing and upcoming sessions with location, activity history and collected
// fines. Everything comes from scoped Firestore listeners and is aggregated here (A-021).
export default function AslabDashboardScreen() {
  const { activeCourseId } = useScope();
  const courseName = useCourseName(activeCourseId);
  const period = usePeriod('week');
  const now = useNow();
  const labs = useCourseLabs(activeCourseId);
  const members = useCourseMembers(activeCourseId);
  const sessions = useCourseSessionsInPeriod(activeCourseId, period.period);
  const live = useCourseLiveSessions(activeCourseId);
  const fines = useCoursePaidFinesInPeriod(activeCourseId, period.period);

  const mapButton = <IconButton icon="map-outline" label="Peta lab" onPress={() => router.push('/peta')} />;
  if (!activeCourseId) {
    return (
      <Screen header={<AppBar title="Dashboard" right={mapButton} />}>
        <EmptyState title="Belum ada mata kuliah" text="Akun ini belum mengelola mata kuliah apa pun." />
      </Screen>
    );
  }

  const activeLabs = labs.data.filter((l) => !l.archived);
  const labById = new Map(labs.data.map((l) => [l.id, l]));
  const periodSessions = sessionsInPeriod(sessions.data, period.period);
  const upcoming = ongoingAndUpcoming(periodSessions, live.data, now);
  const money = collectedFines(fines.data, period.period);
  const loading = labs.loading || members.loading || sessions.loading || live.loading;
  const failed = labs.error || members.error || sessions.error || live.error;

  const openHistory = () =>
    router.push({
      pathname: '/riwayat-kegiatan',
      params: { kind: period.kind, anchor: period.period.start.toISOString() },
    } as Href);

  return (
    <Screen
      header={<AppBar title="Dashboard" subtitle={courseName ? `ASLAB · ${courseName}` : 'ASLAB'} right={mapButton} />}
    >
      <PeriodBar state={period} />
      {failed ? <Banner variant="error" text="Sebagian data dashboard tidak bisa dimuat. Periksa koneksi." /> : null}

      {loading ? (
        <Skeleton rows={2} height={72} />
      ) : (
        <View style={styles.stats}>
          <StatGrid>
            <StatBlock label="Lab" value={activeLabs.length} tint={colors.primaryTint} />
            <StatBlock label="Praktikan" value={members.data.length} tint={colors.highlightTint} />
          </StatGrid>
          <StatGrid>
            <StatBlock
              label={`Sesi ${periodNoun(period.kind, period.period, now)}`}
              value={periodSessions.length}
              tint={colors.paperGrey}
            />
            <StatBlock label="Sesi berlangsung" value={live.data.length} tint={colors.accentTint} />
          </StatGrid>
        </View>
      )}

      {!loading && activeLabs.length === 0 ? (
        <EmptyState
          title="Belum ada lab"
          text="Tambahkan lab dari tab Lab atau impor CSV dari tab Impor."
        />
      ) : null}

      <View style={styles.section}>
        <Text style={[typography.titleMd, styles.ink]}>Sesi berlangsung & berikutnya</Text>
        {!loading && upcoming.length === 0 ? (
          <Text style={[typography.bodyMd, styles.secondary]}>
            Tidak ada sesi berlangsung atau berikutnya di periode ini.
          </Text>
        ) : null}
        {upcoming.length > 0 ? (
          <ListContainer>
            {upcoming.map((s) => {
              const lab = labById.get(s.labId);
              return (
                <ListRow
                  key={s.id}
                  title={`${lab?.name ?? 'Lab'} · ${s.classLabel}`}
                  subtitle={`${lab?.locationLabel ?? '—'} · ${formatDate(s.startAt)} · ${formatTimeRange(s.startAt, s.endAt)}`}
                  right={<StatusChip kind="session" status={sessionPhase(s, now)} viewer="staff" />}
                  onPress={() => router.push(`/aslab/lab/${s.labId}/sesi/${s.id}` as Href)}
                />
              );
            })}
          </ListContainer>
        ) : null}
        <Button variant="text" label="Riwayat kegiatan" onPress={openHistory} />
      </View>

      <ReceiptStrip onPress={() => router.push('/aslab/keuangan')} accessibilityLabel="Lihat riwayat keuangan">
        <Text style={[typography.labelMd, styles.ink]}>DENDA TERKUMPUL</Text>
        <Text style={[typography.monoMd, styles.ink]}>
          {fines.loading ? '…' : `${formatRupiah(money.total)} · ${money.count} tagihan lunas`}
        </Text>
        <Text style={[typography.bodyMd, styles.secondary]}>Lihat riwayat keuangan</Text>
      </ReceiptStrip>
      {fines.error ? <Banner variant="error" text="Data denda tidak bisa dimuat." /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
  stats: { gap: spacing.sm },
  section: { gap: spacing.sm },
});
