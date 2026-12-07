import { Pressable, StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';

export type DecisionOption = { key: string; label: string; enabled: boolean; selected: boolean };

const SELECTED_FILL: Record<string, string> = {
  insert: colors.primary, // Terima
  update: colors.highlightTint, // Perbarui
  deny: colors.ink, // Tolak
};
const SELECTED_TEXT: Record<string, string> = {
  insert: colors.onPrimary,
  update: colors.ink,
  deny: colors.onPrimary,
};

// DESIGN §4 DecisionToggle: joined buttons with ink borders. Selected Terima = primary fill,
// Tolak = ink fill, Perbarui = highlightTint. Each segment is at least 48 dp tall.
export function DecisionToggle({
  options,
  onSelect,
  disabled,
}: {
  options: DecisionOption[];
  onSelect: (key: string) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.group} accessibilityRole="radiogroup">
      {options.map((o, i) => {
        const enabled = o.enabled && !disabled;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: o.selected, disabled: !enabled }}
            accessibilityLabel={o.label}
            disabled={!enabled}
            onPress={() => onSelect(o.key)}
            style={({ pressed }) => [
              styles.segment,
              i > 0 && styles.joined,
              o.selected && { backgroundColor: SELECTED_FILL[o.key] ?? colors.primary },
              !o.enabled && styles.disabled,
              pressed && enabled && !o.selected && styles.pressed,
            ]}
          >
            <Text
              style={[
                typography.labelLg,
                { color: o.selected ? (SELECTED_TEXT[o.key] ?? colors.onPrimary) : o.enabled ? colors.ink : colors.textSecondary },
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  segment: {
    flex: 1,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  joined: { borderLeftWidth: border.width, borderLeftColor: colors.ink },
  disabled: { backgroundColor: colors.paperGrey },
  pressed: { backgroundColor: colors.paperGrey },
});
