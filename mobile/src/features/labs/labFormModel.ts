import { parseDecimal, parseInteger } from './format';
import type { Lab, LabFields } from './types';

// Client-side mirror of backend/src/modules/labs/schemas.ts (BR-005); the server still decides.

export type LabFormValues = {
  code: string;
  name: string;
  locationLabel: string;
  latitude: string;
  longitude: string;
  radiusM: string;
  gracePeriodMin: string;
  fineAmountIdr: string;
};

export type LabFormErrors = Partial<Record<keyof LabFormValues, string>>;

export const emptyLabForm: LabFormValues = {
  code: '',
  name: '',
  locationLabel: '',
  latitude: '',
  longitude: '',
  radiusM: '50',
  gracePeriodMin: '10',
  fineAmountIdr: '',
};

export const labToForm = (lab: Lab): LabFormValues => ({
  code: lab.code,
  name: lab.name,
  locationLabel: lab.locationLabel,
  latitude: String(lab.latitude),
  longitude: String(lab.longitude),
  radiusM: String(lab.radiusM),
  gracePeriodMin: String(lab.gracePeriodMin),
  fineAmountIdr: String(lab.fineAmountIdr),
});

export function validateLabForm(
  values: LabFormValues,
  mode: 'create' | 'edit',
): { errors: LabFormErrors; fields?: LabFields; code: string } {
  const errors: LabFormErrors = {};
  const code = values.code.trim().toUpperCase();
  if (mode === 'create' && !/^[A-Z0-9-]{2,20}$/.test(code))
    errors.code = 'Kode 2–20 karakter: huruf, angka atau tanda hubung.';

  const name = values.name.trim();
  if (!name) errors.name = 'Nama lab wajib diisi.';
  else if (name.length > 100) errors.name = 'Nama lab maksimal 100 karakter.';

  const locationLabel = values.locationLabel.trim();
  if (!locationLabel) errors.locationLabel = 'Label lokasi wajib diisi.';
  else if (locationLabel.length > 120) errors.locationLabel = 'Label lokasi maksimal 120 karakter.';

  const latitude = parseDecimal(values.latitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)
    errors.latitude = 'Latitude antara -90 dan 90.';
  const longitude = parseDecimal(values.longitude);
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)
    errors.longitude = 'Longitude antara -180 dan 180.';

  const radiusM = parseInteger(values.radiusM);
  if (!Number.isInteger(radiusM) || radiusM < 50)
    errors.radiusM = 'Radius minimal 50 m (bilangan bulat).';

  const gracePeriodMin = parseInteger(values.gracePeriodMin);
  if (!Number.isInteger(gracePeriodMin) || gracePeriodMin < 0 || gracePeriodMin > 60) {
    errors.gracePeriodMin = 'Toleransi 0–60 menit (bilangan bulat).';
  }

  const fineAmountIdr = parseInteger(values.fineAmountIdr);
  // D-036: Rp10.000 is Duitku's minimum transaction; the backend enforces the same range.
  if (!Number.isInteger(fineAmountIdr) || fineAmountIdr < 10_000)
    errors.fineAmountIdr = 'Denda minimal Rp10.000.';
  else if (fineAmountIdr > 1_000_000) errors.fineAmountIdr = 'Denda maksimal Rp1.000.000.';

  if (Object.keys(errors).length > 0) return { errors, code };
  return {
    errors,
    code,
    fields: {
      name,
      locationLabel,
      latitude,
      longitude,
      radiusM,
      gracePeriodMin,
      fineAmountIdr,
    },
  };
}
