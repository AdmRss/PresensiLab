import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { DateTimeField } from '@/components/DateTimeField';
import { Chip } from '@/components/States';
import { TextField } from '@/components/TextField';
import type { Lab } from '@/features/labs/types';
import type { CommandOptions } from '@/lib/api';
import { jakartaDate } from '@/lib/time';
import { useCommand } from '@/lib/useCommand';
import { colors, spacing, typography } from '@/theme/tokens';

import { archiveSession, createSession, updateSession, type SessionFields } from './api';
import {
  emptySessionForm,
  sessionToForm,
  validateSessionForm,
  type SessionFormValues,
} from './sessionForm';
import type { Session } from './types';

type Props = {
  labs: Lab[]; // the Asprak's assigned, non-archived labs
  session?: Session; // edit mode (only before the first opening)
  onClose: () => void;
  onDone: (message: string) => void;
};

const save = (options: CommandOptions, labId: string, fields: SessionFields, sessionId?: string) =>
  sessionId ? updateSession(options, sessionId, fields) : createSession(options, labId, fields);

// SCH-002 session form in a BottomSheet (DESIGN §5 "Jadwal / kelola sesi"). The parent mounts it
// only while open, so its state starts fresh each time.
export function SessionSheet({ labs, session, onClose, onDone }: Props) {
  const [values, setValues] = useState<SessionFormValues>(() =>
    session ? sessionToForm(session) : emptySessionForm(jakartaDate(new Date())),
  );
  const [labId, setLabId] = useState(session?.labId ?? labs[0]?.id ?? '');
  const [touched, setTouched] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [reason, setReason] = useState('');
  const saving = useCommand(save);
  const archive = useCommand(archiveSession);
  const busy = saving.running || archive.running;

  const { errors, fields } = validateSessionForm(values, new Date());
  const show = (key: keyof SessionFormValues) => (touched ? errors[key] : undefined);
  const set = (key: keyof SessionFormValues) => (value: string) =>
    setValues((v) => ({ ...v, [key]: value }));

  const submit = async () => {
    setTouched(true);
    if (!fields || !labId) return;
    const result = await saving.run(labId, fields, session?.id);
    if (result) onDone(session ? 'Sesi diperbarui.' : 'Sesi ditambahkan.');
  };
  const confirmArchive = async () => {
    if (!session || reason.trim().length < 3) return;
    const result = await archive.run(session.id, reason.trim());
    if (result) onDone('Sesi diarsipkan.');
  };

  if (archiving && session) {
    return (
      <BottomSheet
        visible
        title="Arsipkan sesi"
        onClose={onClose}
        dismissable={!busy}
        actions={
          <>
            <Button
              variant="destructive"
              label="Arsipkan"
              onPress={confirmArchive}
              loading={archive.running}
              disabled={reason.trim().length < 3}
            />
            <Button
              variant="secondary"
              label="Batal"
              onPress={() => setArchiving(false)}
              disabled={busy}
            />
          </>
        }
      >
        <Text style={[typography.bodyMd, styles.ink]}>
          Sesi yang diarsipkan hilang dari jadwal Praktikan. Hanya bisa jika belum ada presensi,
          izin atau denda.
        </Text>
        <TextField label="Alasan" value={reason} onChangeText={setReason} multiline />
        <CommandStatus {...archive} onRetry={archive.retry} />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      visible
      title={session ? 'Ubah sesi' : 'Tambah sesi'}
      onClose={onClose}
      dismissable={!busy}
      actions={
        <>
          <Button
            label={session ? 'Simpan perubahan' : 'Simpan sesi'}
            onPress={submit}
            loading={saving.running}
          />
          <Button variant="secondary" label="Batal" onPress={onClose} disabled={busy} />
          {session ? (
            <Button
              variant="text"
              label="Arsipkan sesi"
              onPress={() => setArchiving(true)}
              disabled={busy}
            />
          ) : null}
        </>
      }
    >
      {!session && labs.length > 1 ? (
        <View style={styles.labs}>
          {labs.map((lab) => (
            <Chip
              key={lab.id}
              label={lab.code}
              selected={lab.id === labId}
              onPress={() => setLabId(lab.id)}
            />
          ))}
        </View>
      ) : null}
      {labs.length > 0 ? (
        <Text style={[typography.monoSm, styles.secondary]}>
          {labs.find((l) => l.id === labId)?.name ?? ''}
        </Text>
      ) : null}
      <TextField
        label="Judul sesi"
        value={values.title}
        onChangeText={set('title')}
        placeholder="Praktikum Modul 3"
        error={show('title')}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            label="Kelas"
            value={values.classLabel}
            onChangeText={set('classLabel')}
            placeholder="IF-47-01"
            error={show('classLabel')}
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label="Pertemuan"
            value={values.pertemuan}
            onChangeText={set('pertemuan')}
            keyboardType="number-pad"
            mono
            placeholder="8"
            helper="Opsional"
            error={show('pertemuan')}
          />
        </View>
      </View>
      <DateTimeField label="Tanggal" mode="date" value={values.date} onChange={set('date')} />
      <View style={styles.row}>
        <DateTimeField
          label="Mulai"
          mode="time"
          value={values.start}
          onChange={set('start')}
          error={show('start')}
        />
        <DateTimeField
          label="Selesai"
          mode="time"
          value={values.end}
          onChange={set('end')}
          error={show('end')}
        />
      </View>
      <Text style={[typography.bodyMd, styles.secondary]}>
        Waktu dalam WIB. Sesi bisa dibuka mulai 15 menit sebelum jam mulai.
      </Text>
      <CommandStatus {...saving} onRetry={saving.retry} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  labs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
