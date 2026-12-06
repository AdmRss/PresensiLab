import { haversineM, isWithinRadius } from '../../lib/geo';
import { MINUTE_MS } from '../../lib/time';
import type { LocationReading } from './schemas';

// BR-009 / D-012 / D-020 thresholds (initial policy; to be validated on campus).
export const MAX_ACCURACY_M = 50;
export const MAX_AGE_MS = 30 * 1000;
export const MAX_FUTURE_SKEW_MS = 5 * 1000;

export type ReadingFailure = 'INVALID_COORDINATES' | 'LOCATION_INACCURATE' | 'LOCATION_MOCKED' | 'LOCATION_STALE' | 'OUTSIDE_RADIUS';

export type ReadingResult =
  | { ok: true; distanceM: number; accuracyM: number; capturedAt: Date }
  | { ok: false; code: ReadingFailure; distanceM?: number };

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

// Pure validation of one reading against the frozen lab position, using SERVER time `now`.
// The device timestamp is a freshness check only (D-013).
export function assessReading(
  reading: LocationReading,
  target: { latitude: number; longitude: number; radiusM: number },
  now: Date,
): ReadingResult {
  const { latitude, longitude, accuracyM, capturedAt, mocked } = reading;
  if (!finite(latitude) || !finite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return { ok: false, code: 'INVALID_COORDINATES' };
  }
  if (!finite(accuracyM) || accuracyM < 0 || accuracyM > MAX_ACCURACY_M) return { ok: false, code: 'LOCATION_INACCURATE' };
  if (mocked === true) return { ok: false, code: 'LOCATION_MOCKED' };

  const captured = typeof capturedAt === 'string' ? new Date(capturedAt) : null;
  if (!captured || Number.isNaN(captured.getTime())) return { ok: false, code: 'LOCATION_STALE' };
  const age = now.getTime() - captured.getTime();
  if (age > MAX_AGE_MS || age < -MAX_FUTURE_SKEW_MS) return { ok: false, code: 'LOCATION_STALE' };

  const distanceM = haversineM(latitude, longitude, target.latitude, target.longitude);
  if (!isWithinRadius(distanceM, target.radiusM)) return { ok: false, code: 'OUTSIDE_RADIUS', distanceM };
  return { ok: true, distanceM, accuracyM, capturedAt: captured };
}

// ATT-008 / BR-005: on time at or before original start + snapshotted grace; after is late.
export const classify = (now: Date, startAt: Date, gracePeriodMin: number): 'on_time' | 'late' =>
  now.getTime() <= startAt.getTime() + gracePeriodMin * MINUTE_MS ? 'on_time' : 'late';
