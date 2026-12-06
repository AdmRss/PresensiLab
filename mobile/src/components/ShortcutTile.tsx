import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, typography } from '@/theme/tokens';

import type { IconName } from './IconButton';

// DESIGN §4 ShortcutTile: square ≥ 76 dp, tint fill, ink border, radius 8, 22 dp icon +
// labelMd; four per row.
export function ShortcutTile({
  icon,
  label,
  tint,
  onPress,
}: {
  icon: IconName;
  label: string;
  tint: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? colors.paperGrey : tint }]}
    >
      <MaterialCommunityIcons name={icon} size={22} color={colors.ink} />
      <Text style={[typography.labelMd, styles.label]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ShortcutRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    minHeight: 76,
    aspectRatio: 1,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  label: { color: colors.ink, textAlign: 'center' },
});
