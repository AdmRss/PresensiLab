import { MapScreen } from '@/features/map/MapScreen';

// Aslab map, opened from the Dashboard header (D-033): the Aslab tab bar stays as DESIGN.md §5.
export default function PetaScreen() {
  return <MapScreen viewer="staff" back />;
}
