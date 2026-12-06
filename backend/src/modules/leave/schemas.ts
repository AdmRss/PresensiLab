import { z } from 'zod';

// LEA-001: non-empty reason (trimmed), bounded length. No other client fields are accepted.
export const submitLeaveSchema = z.strictObject({ reason: z.string().trim().min(1).max(500) });
export const decisionSchema = z.strictObject({ decision: z.enum(['approved', 'rejected']) });
export const emptyBodySchema = z.strictObject({});
