import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/features/auth/AuthProvider';
import { emailError } from '@/features/auth/validation';
import { useCommand } from '@/lib/useCommand';
import { colors, spacing, typography } from '@/theme/tokens';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const command = useCommand(signIn);

  const errors = {
    email: emailError(email),
    password: password ? undefined : 'Kata sandi wajib diisi.',
  };
  const submit = () => {
    setTouched(true);
    if (errors.email || errors.password) return;
    command.run(email, password);
  };

  return (
    <Screen keyboard contentStyle={styles.content}>
      <Text style={[typography.displayLg, styles.ink]}>PresensiLab</Text>
      <Text style={[typography.bodyLg, styles.secondary]}>Masuk dengan akun kampusmu.</Text>
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        placeholder="nama@contoh.ac.id"
        error={touched ? errors.email : undefined}
      />
      <TextField
        label="Kata sandi"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        error={touched ? errors.password : undefined}
      />
      <CommandStatus {...command} onRetry={command.retry} />
      <Button label="Masuk" onPress={submit} loading={command.running} />
      <Button
        variant="text"
        label="Belum punya akun? Daftar"
        onPress={() => router.replace('/register')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xxl, gap: spacing.lg },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
