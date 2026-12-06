import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/theme/tokens';

import { IconButton } from './IconButton';

type Props = {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
};

// DESIGN §4 AppBar: optional back IconButton + title (headlineMd) + optional right slot.
export function AppBar({ title, subtitle, back, right }: Props) {
  return (
    <View style={styles.bar}>
      {back ? <IconButton icon="arrow-left" label="Kembali" onPress={() => router.back()} /> : null}
      <View style={styles.titles}>
        <Text style={[typography.headlineMd, styles.title]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? <Text style={[typography.monoSm, styles.subtitle]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.page,
    paddingVertical: spacing.md,
    minHeight: 72,
  },
  titles: { flex: 1, gap: 2 },
  title: { color: colors.ink },
  subtitle: { color: colors.textSecondary },
});
