import { z } from 'zod';

// NOT-003. An FCM registration token is the document ID (DATA_MODEL device_tokens/{token}), so
// it must be a valid Firestore ID: FCM's alphabet only, bounded, never "__…__" (reserved).
const tokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_:-]{20,1024}$/, 'Invalid device token')
  .refine((token) => !/^__.*__$/.test(token), 'Invalid device token');

export const registerTokenSchema = z.strictObject({ token: tokenSchema, platform: z.literal('android') });
export const removeTokenSchema = z.strictObject({ token: tokenSchema });
