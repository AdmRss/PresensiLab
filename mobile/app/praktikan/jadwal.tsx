import { StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { useLabsById } from '@/features/labs/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { useLabsSessions, useNow } from '@/features/sessions/hooks';
import { PraktikanSessionCard } from '@/features/sessions/PraktikanSessionCard';
import { groupByDay } from '@/features/sessions/schedule';
import { formatDate } from '@/lib/time';
import { colors, spacing, typography } from '@/theme/tokens';

// SCH-004 Praktikan schedule: sessions of the own lab from today onwards, by WIB day.
export default function PraktikanJadwalScreen() {
  const { memberships } = useScope();
  const labIds = memberships.map((m) => m.labId).filter((id): id is string => !!id);
  const sessions = useLabsSessions(labIds);
  const labs = useLabsById(labIds);
  const now = useNow();
  const days = groupByDay(sessions.data, now);

  return (
    <Screen header={<AppBar title="Jadwal" subtitle="PRAKTIKAN" />}>
      {sessions.loading ? <Skeleton rows={3} height={120} /> : null}
      {sessions.error ? (
        <Banner variant="error" text="Jadwal tidak bisa dimuat. Periksa koneksi." />
      ) : null}
      {!sessions.loading && !sessions.error && days.length === 0 ? (
        <EmptyState
          title="Belum ada jadwal"
          text={
            memberships.length === 0
              ? 'Kamu belum terdaftar di lab praktikum.'
              : 'Asprak belum menjadwalkan sesi.'
          }
        />
      ) : null}
      {days.map((day) => (
        <View key={day.date} style={styles.day}>
          <Text style={[typography.monoSm, styles.secondary]}>
            {formatDate(day.sessions[0].startAt)}
          </Text>
          {day.sessions.map((s) => (
            <PraktikanSessionCard key={s.id} session={s} lab={labs.data[s.labId]} now={now} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  day: { gap: spacing.sm },
  secondary: { color: colors.textSecondary },
});
