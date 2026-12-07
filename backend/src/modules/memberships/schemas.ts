import { z } from 'zod';

import { nimSchema, reasonSchema } from '../../lib/normalize';

// LAB-002 single insert. `update` is the explicit "Perbarui" choice (BR-006): existing
// records are never silently overwritten.
export const insertByNimSchema = z.object({ nim: nimSchema, update: z.boolean().default(false) }).strict();

// LAB-003 Praktikan and LAB-004 Asprak transfer (same course only).
export const transferSchema = z.object({ targetLabId: z.string().trim().min(1).max(128), reason: reasonSchema }).strict();

export type InsertByNimInput = z.infer<typeof insertByNimSchema>;
export type TransferInput = z.infer<typeof transferSchema>;
