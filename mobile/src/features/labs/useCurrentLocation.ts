import * as Location from 'expo-location';
import { useCallback, useState } from 'react';

// One-shot foreground location for filling lab coordinates (not attendance). Location is not
// stored anywhere except as the lab coordinates the Aslab chooses to save.

export type LocationFix = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
};

type State =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'done'; fix: LocationFix }
  | { status: 'error'; message: string; canOpenSettings: boolean };

const TIMEOUT_MS = 20_000;

export function useCurrentLocation() {
  const [state, setState] = useState<State>({ status: 'idle' });

  const locate = useCallback(async (): Promise<LocationFix | null> => {
    setState({ status: 'locating' });
    try {
      if (!(await Location.hasServicesEnabledAsync())) {
        setState({
          status: 'error',
          message:
            'Layanan lokasi (GPS) sedang mati. Aktifkan lokasi di pengaturan perangkat, lalu coba lagi. Koordinat tetap bisa diisi manual.',
          canOpenSettings: false,
        });
        return null;
      }
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setState({
          status: 'error',
          message: permission.canAskAgain
            ? 'Izin lokasi ditolak. Izinkan akses lokasi untuk mengisi koordinat otomatis, atau isi manual.'
            : 'Izin lokasi ditolak permanen. Buka Pengaturan untuk mengizinkan lokasi, atau isi koordinat manual.',
          canOpenSettings: !permission.canAskAgain,
        });
        return null;
      }
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS),
        ),
      ]);
      const fix: LocationFix = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyM: position.coords.accuracy ?? null,
      };
      setState({ status: 'done', fix });
      return fix;
    } catch {
      setState({
        status: 'error',
        message: 'Lokasi belum didapat. Coba lagi di tempat terbuka, atau isi koordinat manual.',
        canOpenSettings: false,
      });
      return null;
    }
  }, []);

  return { state, locate };
}
