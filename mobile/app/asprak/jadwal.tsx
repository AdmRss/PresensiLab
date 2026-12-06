import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { BottomActionBar } from '@/components/BottomActionBar';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { useLabsById } from '@/features/labs/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { isEditable } from '@/features/sessions/actions';
import { useLabsSessions, useNow } from '@/features/sessions/hooks';
import { groupByDay } from '@/features/sessions/schedule';
import { SessionSheet } from '@/features/sessions/SessionSheet';
import { SessionTicket } from '@/features/sessions/SessionTicket';
import type { Session } from '@/features/sessions/types';
import { formatDate } from '@/lib/time';
import { colors, spacing, typography } from '@/theme/tokens';

// SCH-001/002 Asprak schedule: upcoming sessions of the assigned labs, single insert and edit
// (edit and archive only before the first opening). The list updates from the listener after
// the server commits.
export default function AsprakJadwalScreen() {
  const { assignments } = useScope();
  const labIds = assignments.map((a) => a.labId).filter((id): id is string => !!id);
  const sessions = useLabsSessions(labIds);
  const labs = useLabsById(labIds);
  const now = useNow();
  const [sheet, setSheet] = useState<{ session?: Session } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeLabs = Object.values(labs.data)
    .filter((l) => !l.archived)
    .sort((a, b) => a.code.localeCompare(b.code));
  const days = groupByDay(sessions.data, now);

  return (
    <Screen
      header={<AppBar title="Jadwal" subtitle="ASPRAK" />}
      footer={
        activeLabs.length > 0 ? (
          <BottomActionBar>
            <Button
              label="Tambah sesi"
              onPress={() => {
                setNotice(null);
                setSheet({});
              }}
            />
          </BottomActionBar>
        ) : undefined
      }
    >
      {notice ? <Banner variant="info" text={notice} /> : null}
      {sessions.loading ? <Skeleton rows={3} height={120} /> : null}
      {sessions.error ? (
        <Banner variant="error" text="Jadwal tidak bisa dimuat. Periksa koneksi." />
      ) : null}
      {!sessions.loading && !sessions.error && days.length === 0 ? (
        <EmptyState
          title="Belum ada sesi"
          text={
            labIds.length === 0
              ? 'Kamu belum ditugaskan ke lab mana pun.'
              : 'Tambah sesi praktikum untuk lab yang kamu pegang.'
          }
        />
      ) : null}
      {days.map((day) => (
        <View key={day.date} style={styles.day}>
          <Text style={[typography.monoSm, styles.secondary]}>
            {formatDate(day.sessions[0].startAt)}
          </Text>
          {day.sessions.map((s) => {
            const lab = labs.data[s.labId];
            const editable = isEditable(s, now);
            return (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityLabel={editable ? `${s.title}, ubah` : `${s.title}, lihat rekap`}
                onPress={() =>
                  editable
                    ? (setNotice(null), setSheet({ session: s }))
                    : router.push(`/asprak/sesi/${s.id}` as Href)
                }
              >
                <SessionTicket
                  session={s}
                  labName={lab?.name}
                  locationLabel={lab?.locationLabel}
                  viewer="staff"
                  now={now}
                  stub={
                    <Text style={[typography.labelLg, styles.ink]}>
                      {editable ? 'Ubah sesi ›' : 'Lihat rekap ›'}
                    </Text>
                  }
                />
              </Pressable>
            );
          })}
        </View>
      ))}

      {sheet ? (
        <SessionSheet
          labs={
            sheet.session ? activeLabs.filter((l) => l.id === sheet.session?.labId) : activeLabs
          }
          session={sheet.session}
          onClose={() => setSheet(null)}
          onDone={(message) => {
            setSheet(null);
            setNotice(message);
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  day: { gap: spacing.sm },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
