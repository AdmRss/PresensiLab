import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, typography } from '@/theme/tokens';

import type { IconName } from './IconButton';

// DESIGN §4 EmptyState: dashed ticket outline, headlineMd title, bodyMd text, optional action.
export function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.ticket}>
        <MaterialCommunityIcons name="ticket-outline" size={28} color={colors.ink} />
      </View>
      <Text style={[typography.headlineMd, styles.ink, styles.center]}>{title}</Text>
      {text ? (
        <Text style={[typography.bodyMd, styles.secondary, styles.center]}>{text}</Text>
      ) : null}
      {action}
    </View>
  );
}

// DESIGN §4 LoadingState: paperGrey skeleton blocks, no spinners.
export function Skeleton({ rows = 3, height = 56 }: { rows?: number; height?: number }) {
  return (
    <View style={styles.skeletons} accessibilityLabel="Memuat">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.skeleton, { height }]} />
      ))}
    </View>
  );
}

type BannerVariant = 'info' | 'warning' | 'error' | 'offline';

const bannerFill: Record<BannerVariant, string> = {
  info: colors.primaryTint,
  warning: colors.highlightTint,
  error: colors.accentTint,
  offline: colors.paperGrey,
};
const bannerIcon: Record<BannerVariant, IconName> = {
  info: 'information-outline',
  warning: 'timer-sand',
  error: 'alert-circle-outline',
  offline: 'wifi-off',
};

// DESIGN §4 Banner: tint fill + ink border, icon + bodyMd, optional action.
export function Banner({
  variant,
  text,
  action,
}: {
  variant: BannerVariant;
  text: string;
  action?: ReactNode;
}) {
  return (
    <View
      style={[styles.banner, { backgroundColor: bannerFill[variant] }]}
      accessibilityRole="alert"
    >
      <View style={styles.bannerRow}>
        <MaterialCommunityIcons name={bannerIcon[variant]} size={20} color={colors.ink} />
        <Text style={[typography.bodyMd, styles.ink, styles.flex]}>{text}</Text>
      </View>
      {action}
    </View>
  );
}

// Neutral chip (role chips are never coloured, DESIGN §3) and selectable FilterChip (§4).
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const body = (
    <View style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[typography.labelMd, selected ? styles.onPrimary : styles.ink]}>{label}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  ticket: {
    width: 72,
    height: 48,
    borderWidth: border.width,
    borderStyle: 'dashed',
    borderColor: colors.ink,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
  center: { textAlign: 'center' },
  flex: { flex: 1 },
  skeletons: { gap: spacing.sm },
  skeleton: { backgroundColor: colors.paperGrey, borderRadius: radius.lg },
  banner: {
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.sm,
  },
  chipSelected: { backgroundColor: colors.primary },
  onPrimary: { color: colors.onPrimary },
});
