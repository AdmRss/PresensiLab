import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { MemoSlip } from '@/components/MemoSlip';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { useLabsById } from '@/features/labs/hooks';
import { useLabLeaveQueue } from '@/features/leave/hooks';
import { LeaveDecisionSheet } from '@/features/leave/LeaveDecisionSheet';
import type { LeaveRequest } from '@/features/leave/types';
import { useScope } from '@/features/scope/ScopeProvider';
import { useLabMembers } from '@/features/sessions/hooks';
import { formatDate, formatTime } from '@/lib/time';
import { colors, spacing, typography } from '@/theme/tokens';

// LEA-003: pending leave requests of each assigned lab (live). Names come from the lab's
// member list (the Asprak's roster read); the request itself carries no name.
export default function AsprakIzinScreen() {
  const { assignments } = useScope();
  const labIds = [...new Set(assignments.map((a) => a.labId).filter((id): id is string => !!id))];
  const labs = useLabsById(labIds);

  return (
    <Screen header={<AppBar title="Izin" subtitle="MENUNGGU KEPUTUSAN" />}>
      {labIds.length === 0 ? (
        <EmptyState title="Belum ada lab" text="Aslab akan menugaskanmu ke lab praktikum." />
      ) : null}
      {labIds.map((labId) => (
        <LabQueue key={labId} labId={labId} labName={labs.data[labId]?.name ?? 'Lab'} showTitle={labIds.length > 1} />
      ))}
    </Screen>
  );
}

function LabQueue({ labId, labName, showTitle }: { labId: string; labName: string; showTitle: boolean }) {
  const queue = useLabLeaveQueue(labId);
  const members = useLabMembers(labId);
  const [openId, setOpenId] = useState<string | null>(null);
  // Keep the opened request after its decision removes it from the pending list.
  const [snapshot, setSnapshot] = useState<LeaveRequest | null>(null);
  const byUid = new Map(members.data.map((m) => [m.uid, m]));
  const person = (uid: string) => byUid.get(uid) ?? { name: 'Praktikan', nim: '-' };
  const open = queue.data.find((l) => l.id === openId) ?? (snapshot?.id === openId ? snapshot : null);

  return (
    <View style={styles.section}>
      {showTitle ? <Text style={[typography.titleMd, styles.ink]}>{labName}</Text> : null}
      {queue.loading ? <Skeleton rows={2} height={96} /> : null}
      {queue.error ? <Banner variant="error" text="Daftar izin tidak bisa dimuat. Periksa koneksi." /> : null}
      {!queue.loading && !queue.error && queue.data.length === 0 ? (
        <EmptyState title="Tidak ada izin menunggu" text="Izin baru dari Praktikan akan muncul di sini." />
      ) : null}
      {queue.data.map((l) => {
        const p = person(l.uid);
        return (
          <MemoSlip
            key={l.id}
            title={p.name}
            meta={[
              `NIM ${p.nim}`,
              l.sessionTitle,
              l.sessionStartAt ? `${formatDate(l.sessionStartAt)} · ${formatTime(l.sessionStartAt)} WIB` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            body={l.reason}
            numberOfLines={2}
            status={<StatusChip kind="leave" status="pending" />}
            onPress={() => {
              setSnapshot(l);
              setOpenId(l.id);
            }}
            accessibilityLabel={`Izin ${p.name}, ${l.sessionTitle}`}
          />
        );
      })}
      {open ? (
        <LeaveDecisionSheet
          leave={open}
          name={person(open.uid).name}
          nim={person(open.uid).nim}
          onClose={() => {
            setOpenId(null);
            setSnapshot(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.lg, paddingTop: spacing.sm },
  ink: { color: colors.ink },
});
