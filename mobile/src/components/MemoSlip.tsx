import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, typography } from '@/theme/tokens';

type Props = {
  title: string;
  meta?: string; // monoSm line: date, time, name
  body?: string; // the reason, shown in full or truncated
  status: ReactNode; // StatusChip while pending, Stamp once approved
  onPress?: () => void;
  accessibilityLabel?: string;
  numberOfLines?: number;
};

// DESIGN §4 MemoSlip: surface card with a small paper-clip at the top-left and a 1.5 dp ink
// border; used for leave requests.
export function MemoSlip({ title, meta, body, status, onPress, accessibilityLabel, numberOfLines = 3 }: Props) {
  const content = (
    <>
      <View style={styles.clip}>
        <MaterialCommunityIcons name="paperclip" size={20} color={colors.ink} />
      </View>
      <View style={styles.texts}>
        <Text style={[typography.labelLg, styles.ink]}>{title}</Text>
        {meta ? <Text style={[typography.monoSm, styles.secondary]}>{meta}</Text> : null}
        {body ? (
          <Text style={[typography.bodyMd, styles.ink]} numberOfLines={numberOfLines}>
            {body}
          </Text>
        ) : null}
      </View>
      <View style={styles.status}>{status}</View>
    </>
  );
  if (!onPress) return <View style={styles.slip}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.slip, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slip: {
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.md,
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
  pressed: { backgroundColor: colors.paperGrey },
  clip: { position: 'absolute', top: -8, left: spacing.md, transform: [{ rotate: '-20deg' }] },
  texts: { gap: spacing.xs },
  status: { alignItems: 'flex-end' },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
