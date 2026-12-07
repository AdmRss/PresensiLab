import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, Chip, EmptyState, Skeleton } from '@/components/States';
import { createImport } from '@/features/imports/api';
import { parseErrorText, parseImportCsv } from '@/features/imports/csv';
import { isCsvName, pickCsv, shareTemplate } from '@/features/imports/files';
import { useImportJobs } from '@/features/imports/hooks';
import { JOB_STATE_LABELS, summaryLine } from '@/features/imports/rowView';
import { IMPORT_KINDS, TEMPLATES, type ImportKind } from '@/features/imports/templates';
import { useCourseName } from '@/features/labs/hooks';
import { useScope } from '@/features/scope/ScopeProvider';
import { useCommand } from '@/lib/useCommand';
import { border, colors, radius, spacing, typography } from '@/theme/tokens';

// IMP-001: three independent imports (Lab, Praktikan, Asprak), each with its own template.
// The CSV is parsed on the device; the server validates and stages the rows for review.
export default function ImporScreen() {
  const { activeCourseId } = useScope();
  const courseName = useCourseName(activeCourseId);
  const jobs = useImportJobs(activeCourseId);
  const command = useCommand(createImport);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<ImportKind | null>(null);

  const openJob = (jobId: string) => router.push(`/aslab/impor/${jobId}` as Href);

  const download = async (kind: ImportKind) => {
    setProblem(null);
    try {
      await shareTemplate(kind);
    } catch {
      setProblem('Template tidak bisa dibagikan dari perangkat ini.');
    }
  };

  const choose = async (kind: ImportKind) => {
    if (!activeCourseId) return;
    setProblem(null);
    command.reset();
    setBusy(kind);
    try {
      const picked = await pickCsv();
      if (!picked) return;
      if (!isCsvName(picked.name)) {
        setProblem('Pilih file berformat .csv.');
        return;
      }
      const parsed = parseImportCsv(picked.text, kind);
      if (!parsed.ok) {
        setProblem(parseErrorText(parsed.error, kind));
        return;
      }
      const out = await command.run({ type: kind, courseId: activeCourseId, filename: picked.name, rows: parsed.rows });
      if (out) openJob(out.job.id);
    } catch {
      setProblem('File tidak bisa dibaca. Pastikan file CSV berformat teks (UTF-8).');
    } finally {
      setBusy(null);
    }
  };

  if (!activeCourseId) {
    return (
      <Screen header={<AppBar title="Impor" />}>
        <EmptyState title="Belum ada mata kuliah" text="Akun ini belum mengelola mata kuliah apa pun." />
      </Screen>
    );
  }

  const openJobs = jobs.data.filter((j) => j.state !== 'completed');

  return (
    <Screen header={<AppBar title="Impor" subtitle={courseName ? `IMPOR CSV · ${courseName}` : 'IMPOR CSV'} />}>
      {problem ? <Banner variant="error" text={problem} /> : null}
      <CommandStatus running={command.running} slow={command.slow} error={command.error} onRetry={command.retry} />

      {IMPORT_KINDS.map((kind) => (
        <View key={kind} style={styles.card}>
          <Text style={[typography.headlineMd, styles.ink]}>{TEMPLATES[kind].title}</Text>
          <Text style={[typography.bodyMd, styles.secondary]}>{TEMPLATES[kind].description}</Text>
          <Text style={[typography.monoSm, styles.secondary]}>{TEMPLATES[kind].headers.join(',')}</Text>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button variant="secondary" label="Unduh template" onPress={() => download(kind)} />
            </View>
            <View style={styles.flex}>
              <Button
                label="Pilih file CSV"
                onPress={() => choose(kind)}
                loading={busy === kind && command.running}
                disabled={busy !== null}
              />
            </View>
          </View>
        </View>
      ))}

      <Text style={[typography.bodyMd, styles.secondary]}>
        Untuk satu orang saja, gunakan Tambah Praktikan atau Tambah Asprak di halaman Lab.
      </Text>

      <View style={styles.section}>
        <Text style={[typography.titleMd, styles.ink]}>Impor belum selesai</Text>
        {jobs.loading ? <Skeleton rows={2} /> : null}
        {jobs.error ? <Banner variant="error" text="Daftar impor tidak bisa dimuat." /> : null}
        {!jobs.loading && !jobs.error && openJobs.length === 0 ? (
          <Text style={[typography.bodyMd, styles.secondary]}>Tidak ada impor yang menunggu.</Text>
        ) : null}
        {openJobs.length > 0 ? (
          <ListContainer>
            {openJobs.map((job) => (
              <ListRow
                key={job.id}
                title={job.filename}
                subtitle={`${TEMPLATES[job.type].title.toUpperCase()} · ${summaryLine(job.counts)}`}
                right={<Chip label={JOB_STATE_LABELS[job.state]} />}
                chevron
                onPress={() => openJob(job.id)}
              />
            ))}
          </ListContainer>
        ) : null}
      </View>
    </Screen>
  );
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
    gap: spacing.sm,
  },
  buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  flex: { flex: 1 },
  section: { gap: spacing.sm },
});
