import { z } from 'zod';

// NIM: text, trimmed and upper-cased; letters, digits, '.' and '-' only; leading zeros kept.
// No '_' or '/', so it is safe as a document ID and inside composite IDs.
export const nimSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9.-]{3,30}$/, 'NIM must be 3-30 letters, digits, "." or "-"');

// Lab and course codes: stable keys (D-016), upper-cased, A-Z 0-9 and '-'.
export const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{2,20}$/, 'Code must be 2-20 letters, digits or "-"');

export const nameSchema = z.string().trim().min(1).max(100);
export const reasonSchema = z.string().trim().min(3).max(500);
