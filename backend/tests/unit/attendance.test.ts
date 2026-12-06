import { describe, expect, it } from 'vitest';

import { haversineM, isWithinRadius } from '../../src/lib/geo';
import { assessReading, classify } from '../../src/modules/attendance/reading';

const lab = { latitude: -7.0489, longitude: 110.4381, radiusM: 50 };
const now = new Date('2030-03-04T01:10:00.000Z');
const M_PER_DEG_LAT = (Math.PI / 180) * 6_371_008.8;
const reading = (over: Record<string, unknown> = {}) => ({
  latitude: lab.latitude,
  longitude: lab.longitude,
  accuracyM: 12,
  capturedAt: new Date(now.getTime() - 2000).toISOString(),
  mocked: false,
  ...over,
});
const north = (metres: number) => lab.latitude + metres / M_PER_DEG_LAT;

describe('geo', () => {
  it('Haversine is zero for the same point and ~111 km per degree of latitude', () => {
    expect(haversineM(0, 0, 0, 0)).toBe(0);
    expect(haversineM(0, 0, 1, 0)).toBeCloseTo(111_195, -1);
  });

  it('distance equal to the radius passes; anything greater fails (ATT-003-AC01/02)', () => {
    expect(isWithinRadius(50, 50)).toBe(true);
    expect(isWithinRadius(50.0001, 50)).toBe(false);
  });
});

describe('assessReading (BR-009)', () => {
  it('accepts a fresh, accurate reading inside the radius and reports the distance', () => {
    const result = assessReading(reading({ latitude: north(30) }), lab, now);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.distanceM).toBeCloseTo(30, 3);
  });

  it('accepts just inside and rejects just outside the radius', () => {
    expect(assessReading(reading({ latitude: north(49.9) }), lab, now).ok).toBe(true);
    expect(assessReading(reading({ latitude: north(50.1) }), lab, now)).toMatchObject({ ok: false, code: 'OUTSIDE_RADIUS' });
  });

  it.each([
    ['missing latitude', { latitude: undefined }, 'INVALID_COORDINATES'],
    ['latitude out of range', { latitude: 91 }, 'INVALID_COORDINATES'],
    ['missing accuracy', { accuracyM: undefined }, 'LOCATION_INACCURATE'],
    ['null accuracy', { accuracyM: null }, 'LOCATION_INACCURATE'],
    ['accuracy above 50 m', { accuracyM: 50.5 }, 'LOCATION_INACCURATE'],
    ['explicit mock flag', { mocked: true }, 'LOCATION_MOCKED'],
    ['older than 30 s', { capturedAt: new Date(now.getTime() - 30_001).toISOString() }, 'LOCATION_STALE'],
    ['more than 5 s in the future', { capturedAt: new Date(now.getTime() + 5_001).toISOString() }, 'LOCATION_STALE'],
    ['missing capture time', { capturedAt: undefined }, 'LOCATION_STALE'],
    ['unparseable capture time', { capturedAt: 'kemarin' }, 'LOCATION_STALE'],
  ])('rejects %s', (_label, over, code) => {
    expect(assessReading(reading(over), lab, now)).toMatchObject({ ok: false, code });
  });

  it('accepts exactly 50 m accuracy, exactly 30 s old and 5 s future skew; a missing mock flag is allowed', () => {
    expect(assessReading(reading({ accuracyM: 50 }), lab, now).ok).toBe(true);
    expect(assessReading(reading({ capturedAt: new Date(now.getTime() - 30_000).toISOString() }), lab, now).ok).toBe(true);
    expect(assessReading(reading({ capturedAt: new Date(now.getTime() + 5_000).toISOString() }), lab, now).ok).toBe(true);
    expect(assessReading(reading({ mocked: undefined }), lab, now).ok).toBe(true);
  });
});

describe('classify (ATT-008)', () => {
  const start = new Date('2030-03-04T01:00:00.000Z');
  it('exact cutoff is on time; one millisecond later is late', () => {
    expect(classify(new Date(start.getTime() + 10 * 60_000), start, 10)).toBe('on_time');
    expect(classify(new Date(start.getTime() + 10 * 60_000 + 1), start, 10)).toBe('late');
  });
  it('before the start is on time; zero grace makes any time after start late', () => {
    expect(classify(new Date(start.getTime() - 60_000), start, 0)).toBe('on_time');
    expect(classify(new Date(start.getTime() + 1000), start, 0)).toBe('late');
  });
});
