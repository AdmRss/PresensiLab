import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { BottomActionBar } from '@/components/BottomActionBar';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { DecisionToggle } from '@/components/DecisionToggle';
import { Screen } from '@/components/Screen';
import { Banner, Chip, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { useAuth } from '@/features/auth/AuthProvider';
import { commitImport, patchImportRow, recheckImport } from '@/features/imports/api';
import { useImportJob, useImportRows } from '@/features/imports/hooks';
import { RowEditSheet } from '@/features/imports/RowEditSheet';
import {
  actionForTap,
  commitPreview,
  commitSummaryLine,
  FILTERS,
  filterRows,
  isClosed,
  rowChip,
  rowHint,
  rowLabel,
  rowTexts,
  summaryLine,
  toggleOptions,
  type RowChip,
  type RowFilter,
} from '@/features/imports/rowView';
import { TEMPLATES, type ImportKind } from '@/features/imports/templates';
import type { CommitSummary, ImportRow } from '@/features/imports/types';
import { useCommand } from '@/lib/useCommand';
import { border, colors, radius, spacing, typography } from '@/theme/tokens';

// IMP-002/004 Tinjau impor: every row with its server-decided state, DecisionToggle (DESIGN §4,
// D-035), edit sheet, "Cek ulang akun" and "Simpan". Results appear only after the API returns.
export default function TinjauImporScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const { user } = useAuth();
  const job = useImportJob(jobId);
  const rows = useImportRows(jobId, job.data?.courseId);
  const [filter, setFilter] = useState<RowFilter>('all');
  const [editing, setEditing] = useState<ImportRow | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [summary, setSummary] = useState<CommitSummary | null>(null);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const decide = useCommand(patchImportRow);
  const recheck = useCommand(recheckImport);
  const commit = useCommand(commitImport);

  if (job.loading) {
    return (
      <Screen header={<AppBar title="Tinjau impor" back />}>
        <Skeleton rows={5} />
      </Screen>
    );
  }
  if (job.error || !job.data) {
    return (
      <Screen header={<AppBar title="Tinjau impor" back />}>
        <Banner variant="error" text="Impor tidak ditemukan atau tidak bisa dimuat." />
      </Screen>
    );
  }

  const current = job.data;
  const kind: ImportKind = current.type;
  const owner = current.ownerUid === user?.uid;
  const completed = current.state === 'completed';
  const preview = commitPreview(rows.data);
  const needsRecheck = rows.data.some(
    (r) =>
      !isClosed(r) &&
      (r.validationStatus === 'waiting_registration' || r.validationStatus === 'conflict_other_lab' || r.commitStatus === 'failed'),
  );
  const visible = filterRows(rows.data, filter);
  const working = decide.running || recheck.running || commit.running;

  const choose = async (row: ImportRow, key: string) => {
    const option = toggleOptions(row).find((o) => o.action === key);
    const action = option ? actionForTap(row, option) : null;
    if (!action) return;
    setBusyRow(row.id);
    await decide.run(current.id, row.id, { action });
    setBusyRow(null);
  };

  const runCommit = async () => {
    const out = await commit.run(current.id);
    setConfirming(false);
    if (out) setSummary(out.summary);
  };

  const transfer = (row: ImportRow) =>
    router.push({
      pathname: '/aslab/lab/[labId]',
      params: { labId: row.conflictLabId ?? '', transfer: row.conflictMembershipId ?? '' },
    } as Href);

  const header = (
    <View style={styles.headerBlock}>
      <Text style={[typography.monoSm, styles.ink]}>{summaryLine(current.counts)}</Text>
      {summary ? <Banner variant="info" text={commitSummaryLine(summary)} /> : null}
      {completed ? <Banner variant="info" text="Impor selesai. Semua baris sudah disimpan atau ditolak." /> : null}
      {!owner ? <Banner variant="warning" text="Hanya Aslab yang mengunggah file ini yang bisa mengubahnya." /> : null}
      <CommandStatus running={decide.running} slow={decide.slow} error={decide.error} />
      <CommandStatus running={recheck.running} slow={recheck.slow} error={recheck.error} onRetry={recheck.retry} />
      <CommandStatus running={commit.running} slow={commit.slow} error={commit.error} onRetry={commit.retry} />
      {rows.error ? <Banner variant="error" text="Baris impor tidak bisa dimuat." /> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </ScrollView>
      {rows.loading ? <Skeleton rows={4} height={96} /> : null}
    </View>
  );

  return (
    <Screen
      scroll={false}
      header={
        <AppBar title="Tinjau impor" subtitle={`${TEMPLATES[kind].title.toUpperCase()} · ${current.filename}`} back />
      }
      footer={
        owner && !completed ? (
          <BottomActionBar>
            {needsRecheck ? (
              <Button variant="secondary" label="Cek ulang akun" onPress={() => recheck.run(current.id)} loading={recheck.running} disabled={working} />
            ) : null}
            <Button
              label={`Simpan ${preview.save} baris`}
              onPress={() => {
                setSummary(null);
                setConfirming(true);
              }}
              disabled={working || preview.save + preview.deny === 0}
            />
          </BottomActionBar>
        ) : undefined
      }
    >
      <FlatList
        data={visible}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !rows.loading ? <Text style={[typography.bodyMd, styles.secondary]}>Tidak ada baris untuk filter ini.</Text> : undefined
        }
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        renderItem={({ item }) => (
          <RowCard
            kind={kind}
            row={item}
            editable={owner && !isClosed(item)}
            busy={busyRow === item.id}
            disabled={working}
            onChoose={(key) => choose(item, key)}
            onEdit={() => setEditing(item)}
            onTransfer={() => transfer(item)}
          />
        )}
      />

      {editing ? <RowEditSheet kind={kind} jobId={current.id} row={editing} onClose={() => setEditing(null)} /> : null}

      {confirming ? (
        <BottomSheet
          visible
          title="Simpan impor"
          onClose={() => setConfirming(false)}
          dismissable={!commit.running}
          actions={
            <>
              <Button label="Simpan" onPress={runCommit} loading={commit.running} />
              <Button variant="secondary" label="Batal" onPress={() => setConfirming(false)} disabled={commit.running} />
            </>
          }
        >
          <Text style={[typography.monoMd, styles.ink]}>
            {`${preview.save} disimpan · ${preview.deny} ditolak · ${preview.waiting} tetap menunggu registrasi`}
          </Text>
          <Text style={[typography.bodyMd, styles.secondary]}>
            Baris yang ditolak tidak bisa diubah lagi. Baris yang menunggu registrasi tetap bisa disimpan nanti lewat Cek ulang akun.
          </Text>
        </BottomSheet>
      ) : null}
    </Screen>
  );
}

function RowStatusChip({ chip }: { chip: RowChip }) {
  switch (chip.kind) {
    case 'importRow':
      return <StatusChip kind="importRow" status={chip.status} label={chip.label} />;
    case 'leave':
      return <StatusChip kind="leave" status="rejected" label={chip.label} />;
    case 'payment':
      return <StatusChip kind="payment" status="failed" label={chip.label} />;
  }
}

function RowCard({
  kind,
  row,
  editable,
  busy,
  disabled,
  onChoose,
  onEdit,
  onTransfer,
}: {
  kind: ImportKind;
  row: ImportRow;
  editable: boolean;
  busy: boolean;
  disabled: boolean;
  onChoose: (key: string) => void;
  onEdit: () => void;
  onTransfer: () => void;
}) {
  const { title, subtitle } = rowTexts(kind, row);
  const chip = rowChip(row);
  const hint = rowHint(row);
  const options = toggleOptions(row).map((o) => ({ key: o.action, label: o.label, enabled: o.enabled, selected: o.selected }));

  return (
    <View style={styles.card} accessibilityLabel={`Baris ${row.rowNumber}, ${title}`}>
      <View style={styles.cardTop}>
        <Text style={[typography.monoSm, styles.secondary]}>{rowLabel(row.rowNumber)}</Text>
        <View style={styles.texts}>
          <Text style={[typography.labelLg, styles.ink]}>{title}</Text>
          <Text style={[typography.monoSm, styles.secondary]}>{subtitle}</Text>
        </View>
      </View>
      <RowStatusChip chip={chip} />
      {hint ? <Text style={[typography.bodyMd, styles.secondary]}>{hint}</Text> : null}
      {editable ? (
        <>
          <DecisionToggle options={options} onSelect={onChoose} disabled={disabled || busy} />
          <View style={styles.links}>
            <Button variant="text" label="Edit" onPress={onEdit} disabled={disabled} />
            {kind === 'students' && row.validationStatus === 'conflict_other_lab' && row.conflictLabId ? (
              <Button variant="text" label="Pindahkan" onPress={onTransfer} disabled={disabled} />
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
  headerBlock: { gap: spacing.sm, paddingBottom: spacing.md },
  filters: { gap: spacing.sm, paddingVertical: spacing.xs },
  list: { paddingBottom: spacing.xl },
  gap: { height: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTop: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  texts: { flex: 1, gap: 2 },
  links: { flexDirection: 'row', gap: spacing.lg },
});
