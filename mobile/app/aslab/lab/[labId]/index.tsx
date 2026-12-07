import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Avatar, ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, Skeleton } from '@/components/States';
import { formatRupiah } from '@/features/labs/format';
import { useCourseLabs, useLab, useLabRoster } from '@/features/labs/hooks';
import { ArchiveSheet, InsertSheet, TransferSheet } from '@/features/labs/sheets';
import { useLabsSessions, useNow } from '@/features/sessions/hooks';
import { sessionPhase } from '@/features/sessions/types';
import { StatusChip } from '@/components/StatusChip';
import { formatDate, formatTimeRange } from '@/lib/time';
import type { Lab, Member } from '@/features/labs/types';
import { border, colors, radius, spacing, typography } from '@/theme/tokens';

// LAB-001/002/003/005 detail: policy, Praktikan and Asprak lists (live), single insert,
// transfer and archive. Lists change only when the server has committed (Firestore listener).
export default function LabDetailScreen() {
  // `transfer` (membership ID) comes from an import row in another lab: open its transfer sheet.
  const { labId, transfer } = useLocalSearchParams<{ labId: string; transfer?: string }>();
  const { data: lab, loading, error } = useLab(labId);
  const students = useLabRoster('student_memberships', lab?.courseId, lab?.id);
  const assistants = useLabRoster('assistant_assignments', lab?.courseId, lab?.id);
  const courseLabs = useCourseLabs(lab?.courseId ?? null);
  const sessions = useLabsSessions(labId ? [labId] : []);
  const now = useNow();

  const [sheet, setSheet] = useState<'student' | 'assistant' | 'archive' | null>(null);
  const [transferring, setTransferring] = useState<Member | null>(null);
  const [movingAsprak, setMovingAsprak] = useState<Member | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [linkHandled, setLinkHandled] = useState<string | null>(null);
  const linked =
    transfer && transfer !== linkHandled && !lab?.archived
      ? (students.data.find((m) => m.id === transfer) ?? null)
      : null;
  const transferMember = transferring ?? linked;
  const closeTransfer = () => {
    setTransferring(null);
    if (transfer) setLinkHandled(transfer);
  };

  if (loading) {
    return (
      <Screen header={<AppBar title="Lab" back />}>
        <Skeleton rows={5} />
      </Screen>
    );
  }
  if (error || !lab) {
    return (
      <Screen header={<AppBar title="Lab" back />}>
        <Banner variant="error" text="Lab tidak ditemukan atau tidak bisa dimuat." />
      </Screen>
    );
  }

  const edit = () =>
    router.push({
      pathname: '/aslab/lab/[labId]/edit',
      params: { labId: lab.id },
    });

  return (
    <Screen
      header={
        <AppBar
          title={lab.name}
          subtitle={lab.archived ? `${lab.code} · DIARSIPKAN` : lab.code}
          back
          right={
            lab.archived ? undefined : (
              <IconButton icon="pencil-outline" label="Ubah lab" onPress={edit} />
            )
          }
        />
      }
    >
      {lab.archived ? (
        <Banner
          variant="warning"
          text="Lab ini diarsipkan. Data tetap bisa dilihat, tetapi tidak bisa diubah."
        />
      ) : null}
      {notice ? <Banner variant="info" text={notice} /> : null}

      <PolicyCard lab={lab} />

      <Section title={`Praktikan (${students.data.length})`}>
        {students.loading ? <Skeleton rows={2} /> : null}
        {students.error ? (
          <Banner variant="error" text="Daftar Praktikan tidak bisa dimuat." />
        ) : null}
        {!students.loading && !students.error && students.data.length === 0 ? (
          <Empty text="Belum ada Praktikan." />
        ) : null}
        {students.data.length > 0 ? (
          <ListContainer>
            {students.data.map((m) => (
              <ListRow
                key={m.id}
                title={m.name}
                subtitle={`NIM ${m.nim}`}
                left={<Avatar name={m.name} />}
                chevron={!lab.archived}
                onPress={lab.archived ? undefined : () => setTransferring(m)}
                accessibilityLabel={`${m.name}, pindahkan`}
              />
            ))}
          </ListContainer>
        ) : null}
        {students.data.length > 0 && !lab.archived ? (
          <Text style={[typography.bodyMd, styles.secondary]}>
            Ketuk nama Praktikan untuk memindahkannya ke lab lain.
          </Text>
        ) : null}
      </Section>

      <Section title={`Asprak (${assistants.data.length})`}>
        {assistants.loading ? <Skeleton rows={1} /> : null}
        {assistants.error ? (
          <Banner variant="error" text="Daftar Asprak tidak bisa dimuat." />
        ) : null}
        {!assistants.loading && !assistants.error && assistants.data.length === 0 ? (
          <Empty text="Belum ada Asprak." />
        ) : null}
        {assistants.data.length > 0 ? (
          <ListContainer>
            {assistants.data.map((m) => (
              <ListRow
                key={m.id}
                title={m.name}
                subtitle={`NIM ${m.nim}`}
                left={<Avatar name={m.name} tint={colors.highlightTint} />}
                chevron={!lab.archived}
                onPress={lab.archived ? undefined : () => setMovingAsprak(m)}
                accessibilityLabel={`${m.name}, pindahkan`}
              />
            ))}
          </ListContainer>
        ) : null}
        {assistants.data.length > 0 && !lab.archived ? (
          <Text style={[typography.bodyMd, styles.secondary]}>
            Ketuk nama Asprak untuk memindahkannya ke lab lain.
          </Text>
        ) : null}
      </Section>

      <Section title={`Sesi (${sessions.data.length})`}>
        {sessions.loading ? <Skeleton rows={2} /> : null}
        {sessions.error ? <Banner variant="error" text="Daftar sesi tidak bisa dimuat." /> : null}
        {!sessions.loading && !sessions.error && sessions.data.length === 0 ? (
          <Empty text="Belum ada sesi. Asprak lab ini yang menjadwalkan sesi." />
        ) : null}
        {sessions.data.length > 0 ? (
          <ListContainer>
            {[...sessions.data].reverse().map((s) => (
              <ListRow
                key={s.id}
                title={s.title}
                subtitle={`${formatDate(s.startAt)} · ${formatTimeRange(s.startAt, s.endAt)}`}
                right={<StatusChip kind="session" status={sessionPhase(s, now)} viewer="staff" />}
                chevron
                onPress={() => router.push(`/aslab/lab/${lab.id}/sesi/${s.id}` as Href)}
              />
            ))}
          </ListContainer>
        ) : null}
      </Section>

      {!lab.archived ? (
        <View style={styles.actions}>
          <Button label="Tambah Praktikan" onPress={() => setSheet('student')} />
          <Button variant="secondary" label="Tambah Asprak" onPress={() => setSheet('assistant')} />
          <Button variant="text" label="Arsipkan lab" onPress={() => setSheet('archive')} />
        </View>
      ) : null}

      {sheet === 'student' ? (
        <InsertSheet
          kind="student"
          lab={lab}
          visible={sheet === 'student'}
          onClose={() => setSheet(null)}
          onDone={(r) => {
            setSheet(null);
            setNotice(
              `${r.membership.name} ${r.result === 'created' ? 'ditambahkan sebagai Praktikan' : 'diperbarui'}.`,
            );
          }}
        />
      ) : null}
      {sheet === 'assistant' ? (
        <InsertSheet
          kind="assistant"
          lab={lab}
          visible={sheet === 'assistant'}
          onClose={() => setSheet(null)}
          onDone={(r) => {
            setSheet(null);
            setNotice(
              `${r.membership.name} ${r.result === 'created' ? 'ditambahkan sebagai Asprak' : 'diperbarui'}.`,
            );
          }}
        />
      ) : null}
      {sheet === 'archive' ? (
        <ArchiveSheet lab={lab} visible onClose={() => setSheet(null)} />
      ) : null}
      {movingAsprak ? (
        <TransferSheet
          kind="assistant"
          member={movingAsprak}
          labs={courseLabs.data}
          visible
          onClose={() => setMovingAsprak(null)}
          onDone={(target) => {
            setNotice(`${movingAsprak.name} dipindahkan ke ${target.name}.`);
            setMovingAsprak(null);
          }}
        />
      ) : null}
      {transferMember ? (
        <TransferSheet
          member={transferMember}
          labs={courseLabs.data}
          visible
          onClose={closeTransfer}
          onDone={(target) => {
            setNotice(`${transferMember.name} dipindahkan ke ${target.name}.`);
            closeTransfer();
          }}
        />
      ) : null}
    </Screen>
  );
}

function PolicyCard({ lab }: { lab: Lab }) {
  return (
    <View style={styles.card}>
      <Text style={[typography.bodyLg, styles.ink]}>{lab.locationLabel}</Text>
      <Text style={[typography.monoSm, styles.secondary]}>
        {lab.latitude.toFixed(6)}, {lab.longitude.toFixed(6)}
      </Text>
      <View style={styles.policyRow}>
        <Policy label="Radius" value={`${lab.radiusM} m`} />
        <Policy label="Toleransi" value={`${lab.gracePeriodMin} menit`} />
        <Policy label="Denda" value={formatRupiah(lab.fineAmountIdr)} />
      </View>
    </View>
  );
}

function Policy({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.policy}>
      <Text style={[typography.labelMd, styles.secondary]}>{label}</Text>
      <Text style={[typography.monoMd, styles.ink]}>{value}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={[typography.titleMd, styles.ink]}>{title}</Text>
      {children}
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return <Text style={[typography.bodyMd, styles.secondary]}>{text}</Text>;
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
  card: {
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  policyRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  policy: { flex: 1, gap: 2 },
  section: { gap: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
