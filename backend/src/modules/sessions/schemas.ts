import { z } from 'zod';

import { reasonSchema } from '../../lib/normalize';

// SCH-002 / BR-007. Times are UTC ISO strings (API_CONTRACTS §2); the backend derives the
// Asia/Jakarta local date. Interval rules that need the current time live in the service.
const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

const editable = {
  title: z.string().trim().min(1).max(100),
  classLabel: z.string().trim().min(1).max(40),
  pertemuan: z.number().int().min(1).max(100).nullable(),
  startAt: instant,
  endAt: instant,
};

export const createSessionSchema = z
  .object({ labId: z.string().trim().min(1).max(64), ...editable, pertemuan: editable.pertemuan.optional() })
  .strict();

export const updateSessionSchema = z
  .object(editable)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' });

export const reasonBodySchema = z.object({ reason: reasonSchema }).strict();
export const emptyBodySchema = z.object({}).strict();

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;
