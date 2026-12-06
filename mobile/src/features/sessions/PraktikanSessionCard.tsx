import { router, type Href } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { StatusChip } from '@/components/StatusChip';
import { useAuth } from '@/features/auth/AuthProvider';
import type { Lab } from '@/features/labs/types';
import { formatTime } from '@/lib/time';
import { colors, typography } from '@/theme/tokens';

import { useMyAttendance } from './hooks';
import { SessionTicket } from './SessionTicket';
import { sessionPhase, type Session } from './types';

const OPEN_EARLY_MS = 15 * 60 * 1000;

// A Praktikan's session ticket. The stub reflects committed data only: the own attendance
// document (listener) decides "Lihat bukti"; an open session offers "Presensi".
export function PraktikanSessionCard({
  session,
  lab,
  now,
}: {
  session: Session;
  lab?: Lab;
  now: Date;
}) {
  const { user } = useAuth();
  const mine = useMyAttendance(session.id, user?.uid);
  const phase = sessionPhase(session, now);
  const record = mine.data;

  let stub;
  if (record) {
    stub = (
      <>
        <StatusChip kind="attendance" status={record.status} />
        <Button
          variant="secondary"
          label="Lihat bukti"
          onPress={() => router.push(`/bukti/${session.id}` as Href)}
        />
      </>
    );
  } else if (phase === 'open') {
    stub = (
      <Button label="Presensi" onPress={() => router.push(`/presensi/${session.id}` as Href)} />
    );
  } else if (phase === 'scheduled') {
    const opensAt = new Date(session.startAt.getTime() - OPEN_EARLY_MS);
    stub = (
      <Text style={[typography.bodyMd, styles.secondary]}>
        {now < opensAt
          ? `Presensi dibuka oleh Asprak, paling cepat ${formatTime(opensAt)} WIB.`
          : 'Menunggu Asprak membuka sesi.'}
      </Text>
    );
  } else if (!mine.loading) {
    stub = (
      <Text style={[typography.bodyMd, styles.secondary]}>
        {phase === 'overdue' ? 'Waktu sesi habis.' : 'Sesi selesai tanpa presensi.'}
      </Text>
    );
  }

  return (
    <SessionTicket
      session={session}
      labName={lab?.name}
      locationLabel={lab?.locationLabel}
      viewer="praktikan"
      now={now}
      stub={stub}
    />
  );
}

const styles = StyleSheet.create({ secondary: { color: colors.textSecondary } });
