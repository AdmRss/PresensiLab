import type { ReactNode } from 'react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { border, colors, spacing } from '@/theme/tokens';

const TOOTH = 12;
const TOOTH_H = 6;

// DESIGN §4 ReceiptStrip: surface, ink border on top and sides, zigzag bottom edge drawn as one
// SVG polyline with 12 dp teeth. Used for fines and money summaries.
export function ReceiptStrip({
  children,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const [width, setWidth] = useState(0);
  const teeth = Math.max(1, Math.round(width / TOOTH));
  const step = width / teeth;
  const points: string[] = [];
  for (let i = 0; i <= teeth; i += 1) {
    points.push(`${i * step},${i % 2 === 0 ? 0 : TOOTH_H}`);
  }
  const body = (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.body}>{children}</View>
      {width > 0 ? (
        <Svg width={width} height={TOOTH_H + border.width} style={styles.edge}>
          <Polyline
            points={`0,0 ${points.join(' ')} ${width},0`}
            fill={colors.surface}
            stroke={colors.ink}
            strokeWidth={border.width}
          />
        </Svg>
      ) : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: {
    backgroundColor: colors.surface,
    borderTopWidth: border.width,
    borderLeftWidth: border.width,
    borderRightWidth: border.width,
    borderColor: colors.ink,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  edge: { marginTop: -border.width / 2 },
});
