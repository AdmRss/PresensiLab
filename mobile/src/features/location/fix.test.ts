import { better, isFresh, isGoodEnough, locationChip, toFix, type LocationFix } from './fix';

const fix = (accuracyM: number | null, extra: Partial<LocationFix> = {}): LocationFix => ({
  latitude: -6.97,
  longitude: 107.63,
  accuracyM,
  capturedAt: '2026-12-07T01:00:00.000Z',
  mocked: false,
  ...extra,
});

describe('location fix helpers', () => {
  it('maps a raw position and keeps unknown values as null', () => {
    const f = toFix({
      coords: { latitude: 1, longitude: 2, accuracy: null },
      timestamp: Date.parse('2026-12-07T01:00:00Z'),
    });
    expect(f).toEqual({
      latitude: 1,
      longitude: 2,
      accuracyM: null,
      capturedAt: '2026-12-07T01:00:00.000Z',
      mocked: null,
    });
  });

  it('prefers the more accurate reading and ties go to the newer one', () => {
    const a = fix(30);
    const b = fix(12);
    expect(better(a, b)).toBe(b);
    expect(better(b, a)).toBe(b);
    const tie = fix(12, { capturedAt: '2026-12-07T01:00:05.000Z' });
    expect(better(b, tie)).toBe(tie);
    expect(better(b, fix(null))).toBe(b);
    expect(better(null, a)).toBe(a);
  });

  it('stops early at 20 m or better', () => {
    expect(isGoodEnough(fix(20))).toBe(true);
    expect(isGoodEnough(fix(20.5))).toBe(false);
    expect(isGoodEnough(fix(null))).toBe(false);
  });

  it('re-acquires readings older than 20 s', () => {
    const f = fix(10);
    expect(isFresh(f, new Date('2026-12-07T01:00:20.000Z'))).toBe(true);
    expect(isFresh(f, new Date('2026-12-07T01:00:21.000Z'))).toBe(false);
  });

  it('chooses the Location chip like the server checks', () => {
    expect(locationChip(fix(10), 50, 50)).toBe('valid'); // on the radius passes
    expect(locationChip(fix(10), 50.1, 50)).toBe('outside');
    expect(locationChip(fix(51), 1, 50)).toBe('inaccurate');
    expect(locationChip(fix(null), 1, 50)).toBe('inaccurate');
    expect(locationChip(fix(5, { mocked: true }), 1, 50)).toBe('mocked');
  });
});
