import { describe, expect, it } from 'vitest';

import { jakartaDate } from '../../src/lib/time';
import { intervalError, overlaps } from '../../src/modules/sessions/service';

const at = (iso: string) => new Date(iso);

describe('jakartaDate', () => {
  it('uses UTC+7: 16:59 UTC is still the same WIB day, 17:00 UTC is the next', () => {
    expect(jakartaDate(at('2030-03-04T16:59:59Z'))).toBe('2030-03-04');
    expect(jakartaDate(at('2030-03-04T17:00:00Z'))).toBe('2030-03-05');
  });
});

describe('intervalError (BR-007)', () => {
  it('accepts a normal session', () => {
    expect(intervalError(at('2030-03-04T01:00:00Z'), at('2030-03-04T03:00:00Z'))).toBeNull();
  });
  it('rejects end <= start, more than 6 hours, and crossing WIB midnight', () => {
    expect(intervalError(at('2030-03-04T03:00:00Z'), at('2030-03-04T03:00:00Z'))?.code).toBe('VALIDATION_FAILED');
    expect(intervalError(at('2030-03-04T01:00:00Z'), at('2030-03-04T07:00:01Z'))).not.toBeNull();
    expect(intervalError(at('2030-03-04T16:00:00Z'), at('2030-03-04T18:00:00Z'))).not.toBeNull();
  });
  it('allows a session ending exactly at WIB midnight', () => {
    expect(intervalError(at('2030-03-04T15:00:00Z'), at('2030-03-04T17:00:00Z'))).toBeNull();
  });
});

describe('overlaps ([start, end))', () => {
  const a = { startAt: at('2030-03-04T01:00:00Z'), endAt: at('2030-03-04T03:00:00Z') };
  it('adjacent sessions do not overlap; intersecting ones do', () => {
    expect(overlaps(a, { startAt: at('2030-03-04T03:00:00Z'), endAt: at('2030-03-04T04:00:00Z') })).toBe(false);
    expect(overlaps(a, { startAt: at('2030-03-04T02:59:00Z'), endAt: at('2030-03-04T04:00:00Z') })).toBe(true);
    expect(overlaps(a, { startAt: at('2030-03-04T00:00:00Z'), endAt: at('2030-03-04T05:00:00Z') })).toBe(true);
  });
});
