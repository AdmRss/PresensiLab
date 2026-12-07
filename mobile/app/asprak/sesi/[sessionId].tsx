import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { BottomActionBar } from '@/components/BottomActionBar';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { Screen } from '@/components/Screen';
import { Banner, Skeleton } from '@/components/States';
import { TextField } from '@/components/TextField';
import { sessionAction } from '@/features/sessions/actions';
import { closeSession, openSession, reopenSession } from '@/features/sessions/api';
import { useLabMembers, useNow, useSession, useSessionRecords } from '@/features/sessions/hooks';
import { RosterView } from '@/features/sessions/RosterView';
import { SessionTicket } from '@/features/sessions/SessionTicket';
import { sessionPhase } from '@/features/sessions/types';
import { formatTime } from '@/lib/time';
import { useCommand } from '@/lib/useCommand';
import { colors, typography } from '@/theme/tokens';

// ATT-004/005 + SCH-005/006 Asprak live recap: the session ticket, live roster from listeners,
// and the lifecycle action. Status changes show only after the server commits (listener).
export default function AsprakSessionScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const session = useSession(sessionId);
  const s = session.data;
  const members = useLabMembers(s?.labId);
  const records = useSessionRecords(sessionId, s ? { by: 'lab', labId: s.labId } : null);
  const now = useNow();
  const open = useCommand(openSession);
  const close = useCommand(closeSession);
  const reopen = useCommand(reopenSession);
  const [sheet, setSheet] = useState<'close' | 'reopen' | null>(null);
  const [reason, setReason] = useState('');

  const header = <AppBar title={s?.title ?? 'Sesi'} subtitle="REKAP LANGSUNG" back />;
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

  const action = sessionAction(s, now);
  const phase = sessionPhase(s, now);
  const busy = open.running || close.running || reopen.running;

  const confirmClose = async () => {
    if (await close.run(s.id)) setSheet(null);
  };
  const confirmReopen = async () => {
    if (reason.trim().length < 3) return;
    if (await reopen.run(s.id, reason.trim())) {
      setSheet(null);
      setReason('');
    }
  };

  let footer = null;
  if (action.kind === 'open') {
    footer = (
      <Button label="Buka sesi" onPress={() => void open.run(s.id)} loading={open.running} />
    );
  } else if (action.kind === 'wait') {
    footer = (
      <>
        <Button label="Buka sesi" onPress={() => undefined} disabled />
        <Text style={[typography.bodyMd, styles.secondary]}>
          Bisa dibuka mulai {formatTime(action.opensAt)} WIB.
        </Text>
      </>
    );
  } else if (action.kind === 'close') {
    footer = (
      <Button
        variant="destructive"
        label="Tutup sesi"
        onPress={() => {
          close.reset();
          setSheet('close');
        }}
        disabled={busy}
      />
    );
  } else if (action.kind === 'reopen') {
    footer = (
      <Button
        variant="secondary"
        label="Buka ulang"
        onPress={() => {
          reopen.reset();
          setSheet('reopen');
        }}
        disabled={busy}
      />
    );
  }

  return (
    <Screen
      keyboard
      header={header}
      footer={footer ? <BottomActionBar>{footer}</BottomActionBar> : undefined}
    >
      <SessionTicket session={s} viewer="staff" now={now} />
      {action.kind === 'close' && action.overdue ? (
        <Banner
          variant="warning"
          text="WAKTU HABIS. Presensi sudah tidak diterima. Tutup sesi agar Praktikan yang belum hadir tercatat tidak hadir."
        />
      ) : null}
      {action.kind === 'none' && action.reason === 'past' ? (
        <Banner variant="warning" text="Waktu sesi sudah lewat dan sesi tidak pernah dibuka." />
      ) : null}
      <CommandStatus {...open} onRetry={open.retry} />

      <RosterView
        members={members.data}
        records={records.data}
        phase={phase}
        loading={members.loading || records.loading}
        error={!!(members.error || records.error)}
      />

      {sheet === 'close' ? (
        <BottomSheet
          visible
          title="Tutup sesi?"
          onClose={() => setSheet(null)}
          dismissable={!close.running}
          actions={
            <>
              <Button
                variant="destructive"
                label="Tutup sesi"
                onPress={confirmClose}
                loading={close.running}
              />
              <Button
                variant="secondary"
                label="Batal"
                onPress={() => setSheet(null)}
                disabled={close.running}
              />
            </>
          }
        >
          <Text style={[typography.bodyMd, styles.ink]}>
            Praktikan tidak bisa presensi lagi. Yang belum presensi tercatat tidak hadir. Sesi bisa
            dibuka ulang dengan alasan selama belum lewat jam selesai hari ini.
          </Text>
          <CommandStatus {...close} onRetry={close.retry} />
        </BottomSheet>
      ) : null}
      {sheet === 'reopen' ? (
        <BottomSheet
          visible
          title="Buka ulang sesi"
          onClose={() => setSheet(null)}
          dismissable={!reopen.running}
          actions={
            <>
              <Button
                label="Buka ulang"
                onPress={confirmReopen}
                loading={reopen.running}
                disabled={reason.trim().length < 3}
              />
              <Button
                variant="secondary"
                label="Batal"
                onPress={() => setSheet(null)}
                disabled={reopen.running}
              />
            </>
          }
        >
          <Text style={[typography.bodyMd, styles.ink]}>
            Alasan dicatat di log audit. Kebijakan lokasi, toleransi dan denda tetap seperti saat
            sesi pertama kali dibuka.
          </Text>
          <TextField label="Alasan" value={reason} onChangeText={setReason} multiline />
          <CommandStatus {...reopen} onRetry={reopen.retry} />
        </BottomSheet>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
