import { formatRupiah, parseDecimal, parseInteger } from './format';
import { emptyLabForm, validateLabForm, type LabFormValues } from './labFormModel';

const valid: LabFormValues = {
  ...emptyLabForm,
  code: ' lab-b2 ',
  name: 'Lab Jaringan',
  locationLabel: 'Gedung B lt. 2',
  latitude: '-6,9732',
  longitude: '107.6302',
  fineAmountIdr: '10.000',
};

describe('format helpers', () => {
  it('formats rupiah with dot thousands and no space', () => {
    expect(formatRupiah(10000)).toBe('Rp10.000');
    expect(formatRupiah(1000000)).toBe('Rp1.000.000');
    expect(formatRupiah(500)).toBe('Rp500');
  });

  it('accepts a decimal comma and rejects empty input', () => {
    expect(parseDecimal('-6,97')).toBe(-6.97);
    expect(parseDecimal(' ')).toBeNaN();
  });

  it('parses whole numbers with thousand separators only', () => {
    expect(parseInteger('10.000')).toBe(10000);
    expect(parseInteger('12,5')).toBeNaN();
  });
});

describe('validateLabForm', () => {
  it('normalizes a valid form into API fields', () => {
    const result = validateLabForm(valid, 'create');
    expect(result.errors).toEqual({});
    expect(result.code).toBe('LAB-B2');
    expect(result.fields).toEqual({
      name: 'Lab Jaringan',
      locationLabel: 'Gedung B lt. 2',
      latitude: -6.9732,
      longitude: 107.6302,
      radiusM: 50,
      gracePeriodMin: 10,
      fineAmountIdr: 10000,
    });
  });

  it('enforces BR-005 bounds', () => {
    const { errors, fields } = validateLabForm(
      {
        ...valid,
        code: 'x',
        latitude: '91',
        radiusM: '49',
        gracePeriodMin: '61',
        fineAmountIdr: '1000001',
      },
      'create',
    );
    expect(fields).toBeUndefined();
    expect(Object.keys(errors).sort()).toEqual(
      ['code', 'fineAmountIdr', 'gracePeriodMin', 'latitude', 'radiusM'].sort(),
    );
  });

  it('requires at least Rp10.000 (D-036)', () => {
    expect(validateLabForm({ ...valid, fineAmountIdr: '10.000' }, 'create').errors).toEqual({});
    expect(validateLabForm({ ...valid, fineAmountIdr: '9.999' }, 'create').errors.fineAmountIdr).toBe(
      'Denda minimal Rp10.000.',
    );
    expect(
      validateLabForm({ ...valid, fineAmountIdr: '0' }, 'create').errors.fineAmountIdr,
    ).toBeDefined();
  });

  it('ignores the immutable code when editing', () => {
    expect(validateLabForm({ ...valid, code: '' }, 'edit').errors).toEqual({});
  });
});
