import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { border, colors, spacing } from '@/theme/tokens';

// DESIGN §4 BottomActionBar: fixed above the BottomNav; background colour, ink top border,
// 8 dp padding, one or two buttons. On screens without a BottomNav (`safeBottom`) it also
// clears the system gesture bar.
export function BottomActionBar({
  children,
  safeBottom,
}: {
  children: ReactNode;
  safeBottom?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, safeBottom && { paddingBottom: spacing.sm + insets.bottom }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.background,
    borderTopWidth: border.width,
    borderColor: colors.ink,
    padding: spacing.sm,
    paddingHorizontal: spacing.page,
    gap: spacing.sm,
  },
});
