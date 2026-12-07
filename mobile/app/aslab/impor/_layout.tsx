import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

export default function ImporStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
