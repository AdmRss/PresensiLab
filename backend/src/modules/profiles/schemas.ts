import { z } from 'zod';

import { nameSchema, nimSchema } from '../../lib/normalize';

export const initializeProfileSchema = z.object({ nim: nimSchema, name: nameSchema }).strict();

export type InitializeProfileInput = z.infer<typeof initializeProfileSchema>;
