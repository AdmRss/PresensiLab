import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { border, colors, motion, radius, spacing, typography } from '@/theme/tokens';

export type StampKind = 'on_time' | 'late' | 'leave_approved' | 'paid';

// D-026: ink text; the status colour is the border, with the status tint as fill.
const stamps: Record<StampKind, { label: string; border: string; fill: string }> = {
  on_time: { label: 'HADIR', border: colors.primary, fill: colors.primaryTint },
  late: { label: 'TERLAMBAT', border: colors.ink, fill: colors.highlightTint },
  // Same colours as the DISETUJUI and LUNAS chips (DESIGN §3).
  leave_approved: { label: 'IZIN DISETUJUI', border: colors.primary, fill: colors.primaryTint },
  paid: { label: 'LUNAS', border: colors.primary, fill: colors.primaryTint },
};

// DESIGN §4 Stamp: rotated −8°, 3 dp border, inner 1 dp dashed border, headlineMd text.
// Appears with scale 1.15 → 1 and fade-in over 200 ms. Render it ONLY for a result the backend
// has committed (CLAUDE.md: no optimistic attendance or payment success). `compact` trims the
// padding for list cards (MemoSlip).
export function Stamp({ kind, compact }: { kind: StampKind; compact?: boolean }) {
  const s = stamps[kind];
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: motion.surfaceEnter.duration,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: true,
    }).start();
  }, [progress]);
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1.15, 1] });

  return (
    <Animated.View
      accessibilityRole="image"
      accessibilityLabel={`Stempel ${s.label}`}
      style={[
        styles.outer,
        { borderColor: s.border, backgroundColor: s.fill, opacity: progress },
        { transform: [{ rotate: motion.stampRotation }, { scale }] },
      ]}
    >
      <View style={[styles.inner, compact && styles.compact, { borderColor: s.border }]}>
        <Text style={[typography.headlineMd, styles.text]}>{s.label}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    alignSelf: 'center',
    // Room for the −8° rotation: a ~280 dp wide stamp rises and drops ~20 dp at its ends,
    // which would otherwise overlap the text around it.
    marginVertical: 20,
    borderWidth: border.stamp,
    borderRadius: radius.sm,
    padding: 3,
  },
  inner: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.sm - 2,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  compact: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  text: { color: colors.ink, letterSpacing: 1 },
});
