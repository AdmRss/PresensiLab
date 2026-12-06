import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';

import { Divider } from './Divider';

// DESIGN §4 ListContainer: surface, ink border, radius 10, dashed ink dividers between rows.
export function ListContainer({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <View style={styles.container}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <Divider /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

type RowProps = {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

// DESIGN §4 ListRow: min height 48, padding 12, title labelLg, subtitle monoSm.
export function ListRow({
  title,
  subtitle,
  left,
  right,
  chevron,
  onPress,
  accessibilityLabel,
}: RowProps) {
  const content = (
    <>
      {left}
      <View style={styles.texts}>
        <Text style={[typography.labelLg, styles.title]}>{title}</Text>
        {subtitle ? <Text style={[typography.monoSm, styles.subtitle]}>{subtitle}</Text> : null}
      </View>
      {right}
      {chevron ? (
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.ink} />
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

// DESIGN §4 Avatar: 36 dp circle, initials in monoSm, tint fill.
export function Avatar({ name, tint = colors.primaryTint }: { name: string; tint?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return (
    <View style={[styles.avatar, { backgroundColor: tint }]}>
      <Text style={[typography.monoSm, styles.initials]}>{initials || '?'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderColor: colors.ink,
    borderWidth: border.width,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  row: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
  },
  pressed: { backgroundColor: colors.paperGrey },
  texts: { flex: 1, gap: 2 },
  title: { color: colors.ink },
  subtitle: { color: colors.textSecondary },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    borderWidth: border.width,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: colors.ink },
});
