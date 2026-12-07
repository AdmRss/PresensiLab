import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AiResultCard } from '@/components/AiResultCard';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { Stamp } from '@/components/Stamp';
import { StatusChip } from '@/components/StatusChip';
import { useNow } from '@/features/sessions/hooks';
import { useCommand } from '@/lib/useCommand';
import { formatDate, formatTime } from '@/lib/time';
import { colors, spacing, typography } from '@/theme/tokens';

import { decideLeave, retryAnalysis, type LeaveResult } from './api';
import { aiView, categoryLabel, sentimentLabel, type LeaveRequest } from './types';

// LEA-002/003: the assigned Asprak reads the reason and the AI suggestion (supporting only)
// and decides. The outcome (Stamp or DITOLAK chip) is shown only from the committed result.
export function LeaveDecisionSheet({
  leave,
  name,
  nim,
  onClose,
}: {
  leave: LeaveRequest;
  name: string;
  nim: string;
  onClose: () => void;
}) {
  const now = useNow(15_000);
  const decide = useCommand(decideLeave);
  const retry = useCommand(retryAnalysis);
  const [decided, setDecided] = useState<LeaveResult | null>(null);
  // Both decisions are final, so each asks for confirmation first (UX-001-AC03).
  const [confirm, setConfirm] = useState<'approved' | 'rejected' | null>(null);
  const busy = decide.running || retry.running;

  const run = async (decision: 'approved' | 'rejected') => {
    const result = await decide.run(leave.id, decision);
    if (result) setDecided(result);
  };

  const view = aiView(leave, now);
  const actions = decided ? (
    <Button variant="secondary" label="Tutup" onPress={onClose} />
  ) : confirm ? (
    <>
      <Button
        variant={confirm === 'approved' ? 'primary' : 'destructive'}
        label={confirm === 'approved' ? 'Ya, setujui izin' : 'Ya, tolak izin'}
        onPress={() => run(confirm)}
        loading={decide.running}
        disabled={busy}
      />
      <Button variant="secondary" label="Batal" onPress={() => setConfirm(null)} disabled={busy} />
    </>
  ) : (
    <>
      <Button label="Setujui" onPress={() => setConfirm('approved')} disabled={busy} />
      <Button variant="destructive" label="Tolak" onPress={() => setConfirm('rejected')} disabled={busy} />
    </>
  );

  return (
    <BottomSheet
      visible
      title={`Izin ${name}`}
      onClose={onClose}
      dismissable={!busy}
      actions={actions}
    >
      <Text style={[typography.monoSm, styles.secondary]}>NIM {nim}</Text>
      <View style={styles.block}>
        <Text style={[typography.labelMd, styles.secondary]}>SESI</Text>
        <Text style={[typography.bodyLg, styles.ink]}>{leave.sessionTitle}</Text>
        {leave.sessionStartAt ? (
          <Text style={[typography.monoSm, styles.ink]}>
            {formatDate(leave.sessionStartAt)} · {formatTime(leave.sessionStartAt)} WIB
          </Text>
        ) : null}
      </View>
      <View style={styles.block}>
        <Text style={[typography.labelMd, styles.secondary]}>ALASAN</Text>
        <Text style={[typography.bodyLg, styles.ink]}>{leave.reason}</Text>
        {leave.submittedAt ? (
          <Text style={[typography.monoSm, styles.secondary]}>
            Diajukan {formatDate(leave.submittedAt)} · {formatTime(leave.submittedAt)} WIB
          </Text>
        ) : null}
      </View>
      {view === 'ready' && leave.category && leave.sentiment ? (
        <AiResultCard
          state="ready"
          category={categoryLabel[leave.category]}
          sentiment={sentimentLabel[leave.sentiment]}
        />
      ) : view === 'analyzing' ? (
        <AiResultCard state="analyzing" />
      ) : (
        <AiResultCard
          state="unavailable"
          onRetry={decided ? undefined : () => retry.run(leave.id)}
          retrying={retry.running}
        />
      )}
      {decided?.status === 'approved' ? (
        <View style={styles.outcome}>
          <Stamp kind="leave_approved" />
          <Text style={[typography.bodyMd, styles.secondary, styles.center]}>
            Tercatat di server. Presensi {name} untuk sesi ini: IZIN, tanpa denda.
          </Text>
        </View>
      ) : null}
      {decided?.status === 'rejected' ? (
        <View style={styles.outcome}>
          <StatusChip kind="leave" status="rejected" />
          <Text style={[typography.bodyMd, styles.secondary, styles.center]}>
            Izin ditolak dan tercatat di server. Keputusan ini final.
          </Text>
        </View>
      ) : null}
      {confirm === 'approved' && !decided ? (
        <Text style={[typography.bodyMd, styles.ink]}>
          Setujui izin ini? Presensi {name} untuk sesi ini dicatat IZIN tanpa denda. Keputusan final.
        </Text>
      ) : null}
      {confirm === 'rejected' && !decided ? (
        <Text style={[typography.bodyMd, styles.ink]}>
          Tolak izin ini? Keputusan final dan Praktikan tidak bisa mengajukan ulang untuk sesi ini.
        </Text>
      ) : null}
      <CommandStatus {...decide} onRetry={decide.retry} />
      <CommandStatus {...retry} onRetry={retry.retry} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: 2 },
  outcome: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  center: { textAlign: 'center' },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
