import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

export default function LabStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
