import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDateLong } from '@/lib/time';
import { border, colors, radius, spacing, typography } from '@/theme/tokens';

type Props = {
  label: string;
  mode: 'date' | 'time';
  value: string; // WIB wall clock: "YYYY-MM-DD" or "HH:mm"
  onChange: (value: string) => void;
  error?: string;
};

const pad = (n: number) => String(n).padStart(2, '0');

// Opens the native Android picker. The form keeps WIB wall-clock strings; the picker gets a
// device-local Date with the same fields and we read the fields back, so the result is
// correct whatever time zone the phone is set to.
export function DateTimeField({ label, mode, value, onChange, error }: Props) {
  const open = () => {
    const now = new Date();
    const [a, b, c] = value.split(/[-:]/).map(Number);
    const initial =
      mode === 'date' && a && b && c
        ? new Date(a, b - 1, c, 12, 0)
        : mode === 'time' && a !== undefined && b !== undefined && !Number.isNaN(a)
          ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), a, b)
          : now;
    DateTimePickerAndroid.open({
      value: initial,
      mode,
      is24Hour: true,
      onChange: (event, picked) => {
        if (event.type !== 'set' || !picked) return;
        onChange(
          mode === 'date'
            ? `${picked.getFullYear()}-${pad(picked.getMonth() + 1)}-${pad(picked.getDate())}`
            : `${pad(picked.getHours())}:${pad(picked.getMinutes())}`,
        );
      },
    });
  };
  const display = value ? (mode === 'time' ? `${value.replace(':', '.')} WIB` : formatDateLong(value)) : 'Pilih';
  return (
    <View style={styles.field}>
      <Text style={[typography.labelLg, styles.ink]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display}`}
        onPress={open}
        style={[styles.input, error ? styles.inputError : null]}
      >
        <Text style={[typography.monoMd, value ? styles.ink : styles.secondary]}>{display}</Text>
      </Pressable>
      {error ? <Text style={[typography.bodyMd, styles.ink]}>✕ {error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs, flex: 1 },
  input: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.md,
  },
  inputError: { borderWidth: border.focus, borderColor: colors.accent },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
