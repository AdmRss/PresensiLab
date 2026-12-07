import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/lib/errors';
import { parseBody } from '../../src/middleware/validate';
import { createLabSchema, updateLabSchema } from '../../src/modules/labs/schemas';
import { insertByNimSchema } from '../../src/modules/memberships/schemas';
import { initializeProfileSchema } from '../../src/modules/profiles/schemas';

const validLab = {
  courseId: 'IF-PBP',
  code: 'lab-b2',
  name: 'Lab B2',
  locationLabel: 'Gedung B lantai 2',
  latitude: -7.0489,
  longitude: 110.4381,
  radiusM: 50,
  gracePeriodMin: 10,
  fineAmountIdr: 10000,
};

function fieldErrorsOf(fn: () => unknown) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return (error as AppError).fieldErrors ?? {};
  }
  throw new Error('expected validation to fail');
}

describe('profile schema', () => {
  it('normalizes NIM to upper case and keeps leading zeros', () => {
    expect(parseBody(initializeProfileSchema, { nim: ' 0012ab ', name: 'Ani' })).toEqual({ nim: '0012AB', name: 'Ani' });
  });

  it('rejects NIM with characters unsafe for document IDs and unknown fields', () => {
    const errors = fieldErrorsOf(() => parseBody(initializeProfileSchema, { nim: 'A_1/2', name: 'Ani', role: 'aslab' }));
    expect(errors.nim).toBeDefined();
    expect(errors.role).toEqual(['Unknown field']);
  });
});

describe('lab schemas', () => {
  it('accepts the boundary values radius 50, grace 0 and 60', () => {
    expect(parseBody(createLabSchema, validLab).code).toBe('LAB-B2');
    expect(() => parseBody(createLabSchema, { ...validLab, gracePeriodMin: 0 })).not.toThrow();
    expect(() => parseBody(createLabSchema, { ...validLab, gracePeriodMin: 60 })).not.toThrow();
  });

  it('rejects radius < 50, grace outside 0-60, fractional or non-positive fines, bad coordinates', () => {
    const errors = fieldErrorsOf(() =>
      parseBody(createLabSchema, { ...validLab, radiusM: 49, gracePeriodMin: 61, fineAmountIdr: 0, latitude: 91 }),
    );
    expect(Object.keys(errors).sort()).toEqual(['fineAmountIdr', 'gracePeriodMin', 'latitude', 'radiusM']);
    expect(fieldErrorsOf(() => parseBody(createLabSchema, { ...validLab, fineAmountIdr: 2500.5 })).fineAmountIdr).toBeDefined();
    expect(fieldErrorsOf(() => parseBody(createLabSchema, { ...validLab, fineAmountIdr: 1_000_001 })).fineAmountIdr).toBeDefined();
  });

  it('fine minimum is Rp10.000 (D-036) on create and update', () => {
    expect(fieldErrorsOf(() => parseBody(createLabSchema, { ...validLab, fineAmountIdr: 9999 })).fineAmountIdr).toBeDefined();
    expect(parseBody(createLabSchema, { ...validLab, fineAmountIdr: 10_000 }).fineAmountIdr).toBe(10_000);
    expect(parseBody(createLabSchema, { ...validLab, fineAmountIdr: 1_000_000 }).fineAmountIdr).toBe(1_000_000);
    expect(fieldErrorsOf(() => parseBody(updateLabSchema, { fineAmountIdr: 9999 })).fineAmountIdr).toBeDefined();
    expect(parseBody(updateLabSchema, { fineAmountIdr: 10_000 }).fineAmountIdr).toBe(10_000);
  });

  it('does not allow changing code or course on update, nor an empty update', () => {
    expect(fieldErrorsOf(() => parseBody(updateLabSchema, { code: 'X1' })).code).toEqual(['Unknown field']);
    expect(fieldErrorsOf(() => parseBody(updateLabSchema, { courseId: 'X' })).courseId).toEqual(['Unknown field']);
    expect(() => parseBody(updateLabSchema, {})).toThrow(AppError);
  });
});

describe('insert schema', () => {
  it('defaults update to false and rejects client-supplied role or uid', () => {
    expect(parseBody(insertByNimSchema, { nim: '001' })).toEqual({ nim: '001', update: false });
    const errors = fieldErrorsOf(() => parseBody(insertByNimSchema, { nim: '001', uid: 'x', role: 'asprak' }));
    expect(errors.uid).toEqual(['Unknown field']);
  });
});
