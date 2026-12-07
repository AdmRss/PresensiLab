import * as Location from 'expo-location';
import { useCallback, useState } from 'react';

import { better, COLLECT_MS, isGoodEnough, toFix, type LocationFix } from './fix';

// Shared one-shot location helper (BR-009), used by Presensi and the lab form. Location is
// never stored on the device and is only sent with the command that needs it.
//
// 1. Location services and foreground permission.
// 2. Watch at Accuracy.High for up to 10 s, stop early at <= 20 m, keep the best reading.
// 3. If the user declines Google's "Location Accuracy" dialog or High fails or yields nothing,
//    retry once at Balanced without the dialog. The server decides whether it is good enough.

export type LocationProblem =
  'SERVICES_OFF' | 'PERMISSION_DENIED' | 'PERMISSION_BLOCKED' | 'TIMEOUT';

export const locationMessages: Record<LocationProblem, string> = {
  SERVICES_OFF:
    'Layanan lokasi (GPS) sedang mati. Aktifkan lokasi di pengaturan perangkat, lalu coba lagi.',
  PERMISSION_DENIED: 'Izin lokasi ditolak. Izinkan akses lokasi untuk melanjutkan.',
  PERMISSION_BLOCKED:
    'Izin lokasi ditolak permanen. Buka Pengaturan untuk mengizinkan akses lokasi.',
  TIMEOUT: 'Lokasi belum didapat. Pindah ke tempat yang lebih terbuka, lalu coba lagi.',
};

export type LocationState =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'done'; fix: LocationFix }
  | { status: 'error'; problem: LocationProblem; message: string; canOpenSettings: boolean };

export class LocationProblemError extends Error {
  constructor(readonly problem: LocationProblem) {
    super(problem);
  }
}

// Collects readings for `windowMs` after the watch starts (the window does not run while
// Google's settings dialog is open). Resolves with the best reading, or null.
function collect(
  accuracy: Location.Accuracy,
  mayShowUserSettingsDialog: boolean,
  windowMs: number,
) {
  return new Promise<LocationFix | null>((resolve, reject) => {
    let best: LocationFix | null = null;
    let subscription: Location.LocationSubscription | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let done = false;
    const finish = (error?: unknown) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      subscription?.remove();
      if (error) reject(error);
      else resolve(best);
    };
    Location.watchPositionAsync(
      { accuracy, timeInterval: 1000, distanceInterval: 0, mayShowUserSettingsDialog },
      (position) => {
        best = better(best, toFix(position));
        if (isGoodEnough(best)) finish();
      },
      (reason) => finish(new Error(reason)),
    ).then(
      (sub) => {
        subscription = sub;
        if (done) sub.remove();
        else timer = setTimeout(() => finish(), windowMs);
      },
      (error: unknown) => finish(error),
    );
  });
}

// Location services on and foreground permission granted (asks only if Android still allows
// it). Shared by the one-shot fix and the map's position watch.
export async function checkLocationAccess(): Promise<void> {
  if (!(await Location.hasServicesEnabledAsync())) throw new LocationProblemError('SERVICES_OFF');
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== Location.PermissionStatus.GRANTED) {
    throw new LocationProblemError(
      permission.canAskAgain ? 'PERMISSION_DENIED' : 'PERMISSION_BLOCKED',
    );
  }
}

export async function acquireLocation(): Promise<LocationFix> {
  await checkLocationAccess();
  const high = await collect(Location.Accuracy.High, true, COLLECT_MS).catch(() => null);
  if (high) return high;
  const balanced = await collect(Location.Accuracy.Balanced, false, COLLECT_MS).catch(() => null);
  if (balanced) return balanced;
  throw new LocationProblemError('TIMEOUT');
}

export function useLocationFix() {
  const [state, setState] = useState<LocationState>({ status: 'idle' });

  const locate = useCallback(async (): Promise<LocationFix | null> => {
    setState({ status: 'locating' });
    try {
      const fix = await acquireLocation();
      setState({ status: 'done', fix });
      return fix;
    } catch (error) {
      const problem: LocationProblem =
        error instanceof LocationProblemError ? error.problem : 'TIMEOUT';
      setState({
        status: 'error',
        problem,
        message: locationMessages[problem],
        canOpenSettings: problem === 'PERMISSION_BLOCKED',
      });
      return null;
    }
  }, []);

  return { state, locate };
}
