import { z } from 'zod';

import { codeSchema, reasonSchema } from '../../lib/normalize';

// LAB-001/005/006, BR-005. Fine amount: whole rupiah from Rp10.000 (Duitku's minimum
// transaction, D-036) to Rp1.000.000.
export const MIN_FINE_IDR = 10_000;
export const MAX_FINE_IDR = 1_000_000;
const labFields = {
  name: z.string().trim().min(1).max(100),
  locationLabel: z.string().trim().min(1).max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusM: z.number().int().min(50),
  gracePeriodMin: z.number().int().min(0).max(60),
  fineAmountIdr: z.number().int().min(MIN_FINE_IDR).max(MAX_FINE_IDR),
};

export const createLabSchema = z
  .object({ courseId: z.string().trim().min(1).max(64), code: codeSchema, ...labFields })
  .strict();

// courseId and code are immutable after creation (code is the stable key, D-016).
export const updateLabSchema = z
  .object(labFields)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' });

export const archiveLabSchema = z.object({ reason: reasonSchema }).strict();

export type CreateLabInput = z.infer<typeof createLabSchema>;
export type UpdateLabInput = z.infer<typeof updateLabSchema>;
