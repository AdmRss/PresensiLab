import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/features/auth/AuthProvider';
import { nameError, nimError, normalizeNim } from '@/features/auth/validation';
import { useCommand } from '@/lib/useCommand';
import { colors, spacing, typography } from '@/theme/tokens';

// Shown when the account exists but profile initialization did not complete (e.g. NIM taken,
// backend asleep). Retrying with the same NIM is safe: the backend command is idempotent.
export default function CompleteProfileScreen() {
  const { user, initializeProfile, signOut } = useAuth();
  const [form, setForm] = useState({ name: '', nim: '' });
  const [touched, setTouched] = useState(false);
  const command = useCommand(initializeProfile);

  const errors = { name: nameError(form.name), nim: nimError(form.nim) };
  const submit = () => {
    setTouched(true);
    if (errors.name || errors.nim) return;
    command.run({ nim: normalizeNim(form.nim), name: form.name.trim() });
  };

  return (
    <Screen keyboard contentStyle={styles.content}>
      <Text style={[typography.headlineLg, styles.ink]}>Lengkapi profil</Text>
      <Text style={[typography.bodyMd, styles.secondary]}>
        Akun {user?.email ?? ''} sudah dibuat, tetapi profil belum tersimpan. Isi nama dan NIM untuk
        melanjutkan.
      </Text>
      <TextField
        label="Nama"
        value={form.name}
        onChangeText={(name) => setForm((f) => ({ ...f, name }))}
        error={touched ? errors.name : undefined}
      />
      <TextField
        label="NIM"
        value={form.nim}
        onChangeText={(nim) => setForm((f) => ({ ...f, nim }))}
        autoCapitalize="characters"
        mono
        error={touched ? errors.nim : undefined}
      />
      <CommandStatus {...command} onRetry={command.retry} />
      <Button label="Simpan profil" onPress={submit} loading={command.running} />
      <Button variant="secondary" label="Keluar" onPress={signOut} disabled={command.running} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xxl, gap: spacing.lg },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
