import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { useLabsById } from '@/features/labs/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { useLabsSessions, useNow } from '@/features/sessions/hooks';
import { todaysSessions } from '@/features/sessions/schedule';
import { SessionTicket } from '@/features/sessions/SessionTicket';
import { formatDate } from '@/lib/time';
import { colors, typography } from '@/theme/tokens';

// Asprak Sesi tab: today's sessions of the assigned labs (and any still open). Tap for the
// live recap with Buka / Tutup / Buka ulang.
export default function AsprakSesiScreen() {
  const { assignments } = useScope();
  const labIds = assignments.map((a) => a.labId).filter((id): id is string => !!id);
  const sessions = useLabsSessions(labIds);
  const labs = useLabsById(labIds);
  const now = useNow();
  const today = todaysSessions(sessions.data, now);

  return (
    <Screen header={<AppBar title="Sesi hari ini" subtitle={formatDate(now)} />}>
      {sessions.loading ? <Skeleton rows={2} height={120} /> : null}
      {sessions.error ? (
        <Banner variant="error" text="Sesi tidak bisa dimuat. Periksa koneksi." />
      ) : null}
      {!sessions.loading && !sessions.error && today.length === 0 ? (
        <EmptyState
          title="Tidak ada sesi hari ini"
          text="Tambah sesi lewat tab Jadwal. Sesi bisa dibuka mulai 15 menit sebelum mulai."
        />
      ) : null}
      {today.map((s) => {
        const lab = labs.data[s.labId];
        return (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={`${s.title}, buka rekap`}
            onPress={() => router.push(`/asprak/sesi/${s.id}` as Href)}
          >
            <SessionTicket
              session={s}
              labName={lab?.name}
              locationLabel={lab?.locationLabel}
              viewer="staff"
              now={now}
              stub={
                <Text style={[typography.labelLg, styles.ink]}>Lihat rekap & kelola sesi ›</Text>
              }
            />
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({ ink: { color: colors.ink } });
