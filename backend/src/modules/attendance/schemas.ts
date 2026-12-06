import { z } from 'zod';

// API_CONTRACTS §3 check-in payload. Shape only: values are judged by the domain checks in
// reading.ts so each failure gets its own error code (a missing accuracy is
// LOCATION_INACCURATE, not a 400). Unknown fields are still rejected.
const anyNumber = z.number().nullable().optional();

export const checkInSchema = z
  .object({
    location: z
      .object({
        latitude: anyNumber,
        longitude: anyNumber,
        accuracyM: anyNumber,
        capturedAt: z.string().max(40).nullable().optional(),
        mocked: z.boolean().nullable().optional(),
      })
      .strict(),
  })
  .strict();

export type LocationReading = z.infer<typeof checkInSchema>['location'];
