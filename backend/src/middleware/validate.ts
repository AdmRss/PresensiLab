import type { z } from 'zod';

import { AppError, type FieldErrors } from '../lib/errors';

// Validates a request body against a strict Zod schema (unknown fields are rejected by the
// schema itself via .strict()). Throws 400 VALIDATION_FAILED with per-field messages.
export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;

  const fieldErrors: FieldErrors = {};
  for (const issue of result.error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) (fieldErrors[key] ??= []).push('Unknown field');
      continue;
    }
    const key = issue.path.join('.') || '_';
    (fieldErrors[key] ??= []).push(issue.message);
  }
  throw new AppError(400, 'VALIDATION_FAILED', 'Invalid request body', fieldErrors);
}
