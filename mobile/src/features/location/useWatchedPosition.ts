import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import {
  checkLocationAccess,
  locationMessages,
  LocationProblemError,
  type LocationProblem,
} from './useLocationFix';

// MAP-001: the user's position on the map, updated while the screen is in use. The watch runs
// only while `active` (screen focused) and stops on blur/unmount. High accuracy: Balanced
// often stays at network precision (~100 m), which is useless at campus scale. Positions stay in memory for
// drawing the marker: never stored and never sent anywhere.

export type Position = { latitude: number; longitude: number };

export type WatchState =
  | { status: 'off' }
  | { status: 'locating' }
  | { status: 'watching'; position: Position }
  | { status: 'error'; problem: LocationProblem; message: string; canOpenSettings: boolean };

export function useWatchedPosition(active: boolean) {
  // Results are tagged with the attempt they belong to, so "Coba lagi" reads as locating
  // without resetting state inside the effect.
  const [result, setResult] = useState<{ attempt: number; value: WatchState } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;
    const setState = (value: WatchState) => setResult({ attempt, value });
    checkLocationAccess()
      .then(() =>
        Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 5000 },
          (p) => {
            if (cancelled) return;
            setState({
              status: 'watching',
              position: { latitude: p.coords.latitude, longitude: p.coords.longitude },
            });
          },
        ),
      )
      .then((sub) => {
        if (cancelled) sub.remove();
        else subscription = sub;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const problem: LocationProblem =
          error instanceof LocationProblemError ? error.problem : 'TIMEOUT';
        setState({
          status: 'error',
          problem,
          message: locationMessages[problem],
          canOpenSettings: problem === 'PERMISSION_BLOCKED',
        });
      });
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [active, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const state: WatchState = !active
    ? { status: 'off' }
    : result && result.attempt === attempt
      ? result.value
      : { status: 'locating' };
  return { state, retry };
}
