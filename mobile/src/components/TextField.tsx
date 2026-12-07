import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { border, colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string;
  helper?: string;
  unit?: string; // suffix such as "m", "menit", "Rp"
  mono?: boolean; // DM Mono for data values (NIM, numbers, coordinates)
};

// DESIGN §4 TextField: label above, 48 dp input, 1.5 dp ink border; focus 2 dp primary;
// error 2 dp accent + message with a pink ✕ icon. Password fields (secureTextEntry) get an eye
// button to show or hide the text.
export function TextField({
  label,
  error,
  helper,
  unit,
  mono,
  multiline,
  secureTextEntry,
  ...input
}: Props) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[typography.labelLg, styles.label]}>{label}</Text>
      <View
        style={[
          styles.box,
          multiline && styles.multiline,
          focused && styles.focused,
          !!error && styles.error,
        ]}
      >
        {unit === 'Rp' ? <Text style={[typography.monoMd, styles.unit]}>Rp</Text> : null}
        <TextInput
          {...input}
          secureTextEntry={secureTextEntry && !revealed}
          multiline={multiline}
          accessibilityLabel={label}
          placeholderTextColor={colors.textSecondary}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[
            mono ? typography.monoMd : typography.bodyMd,
            styles.input,
            multiline && styles.multilineInput,
          ]}
        />
        {unit && unit !== 'Rp' ? (
          <Text style={[typography.monoMd, styles.unit]}>{unit}</Text>
        ) : null}
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            onPress={() => setRevealed((r) => !r)}
            hitSlop={2}
            style={({ pressed }) => [styles.reveal, pressed && styles.revealPressed]}
          >
            <MaterialCommunityIcons
              name={revealed ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={colors.ink}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View style={styles.errorRow}>
          <MaterialCommunityIcons name="close-circle" size={16} color={colors.accent} />
          <Text style={[typography.bodyMd, styles.errorText]}>{error}</Text>
        </View>
      ) : helper ? (
        <Text style={[typography.bodyMd, styles.helper]}>{helper}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { color: colors.ink },
  box: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.ink,
    borderWidth: border.width,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  multiline: { alignItems: 'flex-start', paddingVertical: spacing.sm },
  focused: { borderColor: colors.primary, borderWidth: border.focus },
  error: { borderColor: colors.accent, borderWidth: border.focus },
  input: { flex: 1, color: colors.ink, paddingVertical: spacing.sm },
  multilineInput: { minHeight: 72, textAlignVertical: 'top' },
  unit: { color: colors.textSecondary },
  // 48 dp touch target flush with the box's right edge.
  reveal: {
    width: touchTarget,
    height: touchTarget - 2 * border.width,
    marginRight: -spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealPressed: { opacity: 0.6 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  errorText: { color: colors.ink, flex: 1 },
  helper: { color: colors.textSecondary },
});
