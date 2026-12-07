import { router } from 'expo-router';

import { IconButton } from '@/components/IconButton';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

export default function AslabDashboardScreen() {
  return (
    <PlaceholderScreen
      title="Dashboard"
      right={<IconButton icon="map-outline" label="Peta lab" onPress={() => router.push('/peta')} />}
    />
  );
}
