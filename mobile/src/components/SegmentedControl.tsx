import { Pressable, StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';

// DESIGN §4 SegmentedControl: surface container with ink border and padding 4; the selected
// segment has a primary fill and ink border. Used for Hari / Minggu / Bulan.
export function SegmentedControl<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <View style={styles.container} accessibilityRole="tablist">
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text style={[typography.labelLg, { color: selected ? colors.onPrimary : colors.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.md,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    minHeight: touchTarget - 2 * spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: border.width,
    borderColor: 'transparent',
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.ink },
});
