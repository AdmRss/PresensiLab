import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme/tokens';

type Props = {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  contentStyle?: ViewStyle;
  // Form screens: Android apps are edge-to-edge, so the window does not resize for the keyboard;
  // padding keeps the focused input and the footer's primary button above it (UX-001-AC05).
  keyboard?: boolean;
};

// DESIGN §4 Screen: background colour, 16 dp horizontal padding, safe area (top; tabs own the bottom).
export function Screen({ children, header, footer, scroll = true, contentStyle, keyboard = false }: Props) {
  const body = (
    <>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>
      )}
      {footer}
    </>
  );
  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      {header}
      {keyboard ? (
        <KeyboardAvoidingView behavior="padding" style={styles.fill}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: {
    paddingHorizontal: spacing.page,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  fill: { flex: 1 },
});
