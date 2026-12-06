import { StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, typography } from '@/theme/tokens';

// DESIGN §4 StatBlock: tint fill, ink border, radius 8; label labelMd, value monoLg.
// (The halftone texture is left for the polish pass.)
export function StatBlock({
  label,
  value,
  tint,
}: {
  label: string;
  value: number | string;
  tint: string;
}) {
  return (
    <View
      style={[styles.block, { backgroundColor: tint }]}
      accessibilityLabel={`${label} ${value}`}
    >
      <Text style={[typography.labelMd, styles.ink]}>{label}</Text>
      <Text style={[typography.monoLg, styles.ink]}>{value}</Text>
    </View>
  );
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

const styles = StyleSheet.create({
  block: {
    flexBasis: '22%',
    flexGrow: 1,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  grid: { flexDirection: 'row', gap: spacing.sm },
  ink: { color: colors.ink },
});
