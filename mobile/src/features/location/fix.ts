// Pure parts of the location helper (unit-tested): reading shape and best-reading choice.

export type LocationFix = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  capturedAt: string; // ISO, device clock: a freshness check for the server only
  mocked: boolean | null;
};

export type RawPosition = {
  coords: { latitude: number; longitude: number; accuracy: number | null };
  timestamp: number;
  mocked?: boolean;
};

export const toFix = (p: RawPosition): LocationFix => ({
  latitude: p.coords.latitude,
  longitude: p.coords.longitude,
  accuracyM:
    typeof p.coords.accuracy === 'number' && Number.isFinite(p.coords.accuracy)
      ? p.coords.accuracy
      : null,
  capturedAt: new Date(p.timestamp).toISOString(),
  mocked: typeof p.mocked === 'boolean' ? p.mocked : null,
});

// Lower reported accuracy wins; a reading without accuracy only beats nothing. Ties go to
// the newer reading.
export function better(current: LocationFix | null, next: LocationFix): LocationFix {
  if (!current) return next;
  if (next.accuracyM === null) return current.accuracyM === null ? next : current;
  if (current.accuracyM === null) return next;
  return next.accuracyM <= current.accuracyM ? next : current;
}

export const GOOD_ENOUGH_M = 20; // BR-009: stop early at <= 20 m
export const COLLECT_MS = 10_000; // BR-009: collect for up to ~10 s

export const isGoodEnough = (fix: LocationFix) =>
  fix.accuracyM !== null && fix.accuracyM <= GOOD_ENOUGH_M;

// Mirrors the backend's limits (backend/src/modules/attendance/reading.ts) for the preview only.
export const MAX_ACCURACY_M = 50;
export const REFRESH_AFTER_MS = 20_000; // re-acquire before sending (server rejects > 30 s)

export const isFresh = (fix: LocationFix, now: Date) =>
  now.getTime() - new Date(fix.capturedAt).getTime() <= REFRESH_AFTER_MS;

export type LocationChip = 'valid' | 'outside' | 'inaccurate' | 'mocked';

// The Location chip shown with a reading. The server repeats every check and decides.
export function locationChip(fix: LocationFix, distanceM: number, radiusM: number): LocationChip {
  if (fix.mocked === true) return 'mocked';
  if (fix.accuracyM === null || fix.accuracyM > MAX_ACCURACY_M) return 'inaccurate';
  return distanceM <= radiusM ? 'valid' : 'outside';
}
