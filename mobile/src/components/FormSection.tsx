import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/theme/tokens';

import { Divider } from './Divider';

// DESIGN §4 FormSection: title in titleMd, fields with 12 dp gap, dashed divider between sections.
export function FormSection({
  title,
  children,
  divider = true,
}: {
  title: string;
  children: ReactNode;
  divider?: boolean;
}) {
  return (
    <View style={styles.section}>
      {divider ? <Divider /> : null}
      <Text style={[typography.titleMd, styles.title]}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  title: { color: colors.ink, marginTop: spacing.xs },
});
