import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { Banner, Chip } from '@/components/States';
import { TextField } from '@/components/TextField';
import { nimError, normalizeNim } from '@/features/auth/validation';
import { messageFor } from '@/lib/errorMessages';
import { useCommand } from '@/lib/useCommand';
import { colors, spacing, typography } from '@/theme/tokens';

import { archiveLab, insertAssistant, insertStudent, transferAssistant, transferStudent } from './api';
import type { InsertResult, Lab, Member } from './types';

// Sheets are mounted only while open, so each opening starts with fresh state.

// LAB-002 single insert. On ALREADY_EXISTS the Aslab may explicitly choose "Perbarui data"
// (BR-006: existing records are never silently overwritten).
export function InsertSheet({
  kind,
  lab,
  visible,
  onClose,
  onDone,
}: {
  kind: 'student' | 'assistant';
  lab: Lab;
  visible: boolean;
  onClose: () => void;
  onDone: (result: InsertResult) => void;
}) {
  const [nim, setNim] = useState('');
  const [touched, setTouched] = useState(false);
  const command = useCommand(kind === 'student' ? insertStudent : insertAssistant);
  const error = nimError(nim);
  const submit = async (update: boolean) => {
    setTouched(true);
    if (error) return;
    const result = await command.run(lab.id, normalizeNim(nim), update);
    if (result) onDone(result);
  };
  const alreadyExists = command.error?.code === 'ALREADY_EXISTS';
  const roleLabel = kind === 'student' ? 'Praktikan' : 'Asprak';

  return (
    <BottomSheet
      visible={visible}
      title={`Tambah ${roleLabel}`}
      onClose={onClose}
      dismissable={!command.running}
      actions={
        <>
          {alreadyExists ? (
            <Button label="Perbarui data" onPress={() => submit(true)} loading={command.running} />
          ) : (
            <Button label="Tambahkan" onPress={() => submit(false)} loading={command.running} />
          )}
          <Button variant="secondary" label="Batal" onPress={onClose} disabled={command.running} />
        </>
      }
    >
      <Text style={[typography.bodyMd, styles.secondary]}>
        {kind === 'student'
          ? `Masukkan NIM akun yang sudah terdaftar. Ia akan menjadi Praktikan di ${lab.name}.`
          : `Masukkan NIM akun yang sudah terdaftar. Ia mendapat akses Asprak hanya untuk ${lab.name}.`}
      </Text>
      <TextField
        label="NIM"
        value={nim}
        onChangeText={setNim}
        autoCapitalize="characters"
        mono
        error={touched ? error : undefined}
      />
      {alreadyExists ? (
        <Banner
          variant="info"
          text={`${messageFor('ALREADY_EXISTS')} Pilih "Perbarui data" untuk menyegarkan nama dan NIM dari profil.`}
        />
      ) : (
        <CommandStatus {...command} onRetry={command.retry} />
      )}
    </BottomSheet>
  );
}

// LAB-003 Praktikan / LAB-004 Asprak transfer to another lab of the same course (prospective;
// history untouched).
export function TransferSheet({
  kind = 'student',
  member,
  labs,
  visible,
  onClose,
  onDone,
}: {
  kind?: 'student' | 'assistant';
  member: Member | null;
  labs: Lab[];
  visible: boolean;
  onClose: () => void;
  onDone: (target: Lab) => void;
}) {
  const [targetId, setTargetId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const command = useCommand(kind === 'assistant' ? transferAssistant : transferStudent);
  const targets = labs.filter((l) => !l.archived && l.id !== member?.labId);
  const errors = {
    target: targetId ? undefined : 'Pilih lab tujuan.',
    reason: reason.trim().length >= 3 ? undefined : 'Alasan minimal 3 karakter.',
  };
  const submit = async () => {
    setTouched(true);
    if (!member || errors.target || errors.reason || !targetId) return;
    const result = await command.run(member.id, targetId, reason.trim());
    const target = targets.find((l) => l.id === targetId);
    if (result && target) onDone(target);
  };

  return (
    <BottomSheet
      visible={visible}
      title={kind === 'assistant' ? 'Pindahkan Asprak' : 'Pindahkan Praktikan'}
      onClose={onClose}
      dismissable={!command.running}
      actions={
        <>
          <Button
            label="Pindahkan"
            onPress={submit}
            loading={command.running}
            disabled={targets.length === 0}
          />
          <Button variant="secondary" label="Batal" onPress={onClose} disabled={command.running} />
        </>
      }
    >
      <Text style={[typography.labelLg, styles.ink]}>{member?.name}</Text>
      <Text style={[typography.monoSm, styles.secondary]}>NIM {member?.nim}</Text>
      <Text style={[typography.bodyMd, styles.secondary]}>
        {kind === 'assistant'
          ? 'Akses Asprak pindah ke lab tujuan. Sesi dan riwayat lab lama tidak berubah.'
          : 'Berlaku untuk sesi berikutnya. Riwayat presensi, izin dan denda tetap di lab lama.'}
      </Text>
      <Text style={[typography.labelLg, styles.ink]}>Lab tujuan</Text>
      {targets.length === 0 ? (
        <Text style={[typography.bodyMd, styles.secondary]}>
          Tidak ada lab aktif lain di mata kuliah ini.
        </Text>
      ) : (
        <View style={styles.chips}>
          {targets.map((lab) => (
            <Chip
              key={lab.id}
              label={`${lab.code} · ${lab.name}`}
              selected={lab.id === targetId}
              onPress={() => setTargetId(lab.id)}
            />
          ))}
        </View>
      )}
      {touched && errors.target ? (
        <Text style={[typography.bodyMd, styles.ink]}>{errors.target}</Text>
      ) : null}
      <TextField
        label="Alasan"
        value={reason}
        onChangeText={setReason}
        multiline
        error={touched ? errors.reason : undefined}
      />
      <CommandStatus {...command} onRetry={command.retry} />
    </BottomSheet>
  );
}

// Archive with a reason (audited); the lab and its history are kept.
export function ArchiveSheet({
  lab,
  visible,
  onClose,
}: {
  lab: Lab;
  visible: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const command = useCommand(archiveLab);
  const error = reason.trim().length >= 3 ? undefined : 'Alasan minimal 3 karakter.';
  const submit = async () => {
    setTouched(true);
    if (error) return;
    if (await command.run(lab.id, reason.trim())) onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      title="Arsipkan lab"
      onClose={onClose}
      dismissable={!command.running}
      actions={
        <>
          <Button
            variant="destructive"
            label="Arsipkan"
            onPress={submit}
            loading={command.running}
          />
          <Button variant="secondary" label="Batal" onPress={onClose} disabled={command.running} />
        </>
      }
    >
      <Text style={[typography.bodyMd, styles.secondary]}>
        {lab.name} tidak bisa menerima Praktikan, Asprak atau pemindahan baru. Riwayat tetap
        tersimpan.
      </Text>
      <TextField
        label="Alasan"
        value={reason}
        onChangeText={setReason}
        multiline
        error={touched ? error : undefined}
      />
      <CommandStatus {...command} onRetry={command.retry} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
