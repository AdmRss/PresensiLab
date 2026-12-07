import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  emailError,
  nameError,
  nimError,
  normalizeNim,
  passwordError,
} from '@/features/auth/validation';
import { useCommand } from '@/lib/useCommand';
import { colors, spacing, typography } from '@/theme/tokens';

// AUTH-001: create the Firebase account, then initialize the profile through the backend.
// Registration grants no role; access comes from Aslab assignment.
export default function RegisterScreen() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    name: '',
    nim: '',
    email: '',
    password: '',
  });
  const [touched, setTouched] = useState(false);
  const command = useCommand(register);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const errors = {
    name: nameError(form.name),
    nim: nimError(form.nim),
    email: emailError(form.email),
    password: passwordError(form.password),
  };
  const submit = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    command.run({
      email: form.email,
      password: form.password,
      nim: normalizeNim(form.nim),
      name: form.name.trim(),
    });
  };
  const show = (key: keyof typeof errors) => (touched ? errors[key] : undefined);

  return (
    <Screen keyboard contentStyle={styles.content}>
      <Text style={[typography.displayLg, styles.ink]}>Daftar</Text>
      <Text style={[typography.bodyLg, styles.secondary]}>
        Akun baru belum punya peran. Aslab yang mendaftarkanmu ke lab.
      </Text>
      <TextField
        label="Nama"
        value={form.name}
        onChangeText={set('name')}
        autoComplete="name"
        error={show('name')}
      />
      <TextField
        label="NIM"
        value={form.nim}
        onChangeText={set('nim')}
        autoCapitalize="characters"
        mono
        error={show('nim')}
        helper="Pastikan NIM benar. NIM tidak bisa diubah setelah terdaftar."
      />
      <TextField
        label="Email"
        value={form.email}
        onChangeText={set('email')}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        error={show('email')}
      />
      <TextField
        label="Kata sandi"
        value={form.password}
        onChangeText={set('password')}
        secureTextEntry
        autoComplete="new-password"
        error={show('password')}
      />
      <CommandStatus {...command} onRetry={command.retry} />
      <Button label="Daftar" onPress={submit} loading={command.running} />
      <Button
        variant="text"
        label="Sudah punya akun? Masuk"
        onPress={() => router.replace('/login')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xxl, gap: spacing.lg },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
