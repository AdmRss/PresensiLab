import { useLocalSearchParams } from 'expo-router';

import { AppBar } from '@/components/AppBar';
import { Screen } from '@/components/Screen';
import { Banner, Skeleton } from '@/components/States';
import { useLabRoster } from '@/features/labs/hooks';
import { useNow, useSession, useSessionRecords } from '@/features/sessions/hooks';
import { RosterView } from '@/features/sessions/RosterView';
import { SessionTicket } from '@/features/sessions/SessionTicket';
import { sessionPhase } from '@/features/sessions/types';

// Aslab read-only session recap (course scope). No lifecycle actions: those belong to the Asprak.
export default function AslabSessionScreen() {
  const { sessionId } = useLocalSearchParams<{ labId: string; sessionId: string }>();
  const session = useSession(sessionId);
  const s = session.data;
  const members = useLabRoster('student_memberships', s?.courseId, s?.labId);
  const records = useSessionRecords(sessionId, s ? { by: 'course', courseId: s.courseId } : null);
  const now = useNow();

  const header = <AppBar title={s?.title ?? 'Sesi'} subtitle="REKAP SESI" back />;
  if (session.loading) {
    return (
      <Screen header={header}>
        <Skeleton rows={5} />
      </Screen>
    );
  }
  if (!s) {
    return (
      <Screen header={header}>
        <Banner variant="error" text="Sesi tidak ditemukan atau tidak bisa dimuat." />
      </Screen>
    );
  }
  return (
    <Screen keyboard header={header}>
      <SessionTicket session={s} viewer="staff" now={now} />
      <RosterView
        members={members.data}
        records={records.data.filter((r) => r.labId === s.labId)}
        phase={sessionPhase(s, now)}
        loading={members.loading || records.loading}
        error={!!(members.error || records.error)}
      />
    </Screen>
  );
}
