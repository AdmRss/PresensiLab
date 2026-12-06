import { z } from 'zod';

// Empty values in .env files (KEY=) count as unset.
const optionalString = z.preprocess((value) => (value === '' ? undefined : value), z.string().min(1).optional());
const optionalUrl = z.preprocess((value) => (value === '' ? undefined : value), z.url().optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  FIREBASE_PROJECT_ID: optionalString,
  FIREBASE_CLIENT_EMAIL: optionalString,
  FIREBASE_PRIVATE_KEY: optionalString,
  // Read by the Admin SDK itself; mirrored here so we can tell emulator mode apart.
  FIRESTORE_EMULATOR_HOST: optionalString,
  FIREBASE_AUTH_EMULATOR_HOST: optionalString,
  // Public HTTPS base of this server (ngrok static domain, D-027): Duitku callback/return URLs.
  PUBLIC_BASE_URL: optionalUrl,
  // Leave AI gateway (D-028) and Duitku Sandbox (D-029). Secrets: never logged or echoed.
  AI_BASE_URL: optionalUrl,
  AI_API_KEY: optionalString,
  AI_MODEL: optionalString,
  DUITKU_MERCHANT_CODE: optionalString,
  DUITKU_API_KEY: optionalString,
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    // Name the fields only; never echo values (they may be secrets).
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid backend configuration: ${fields}`);
  }
  return result.data;
}

const INTEGRATION_KEYS = ['PUBLIC_BASE_URL', 'AI_BASE_URL', 'AI_API_KEY', 'DUITKU_MERCHANT_CODE', 'DUITKU_API_KEY'] as const;

// Production must run with the real AI and payment adapters (CLAUDE.md: mocks only in tests).
// Mocks can only be injected through test dependencies, never selected by configuration.
export function assertProductionIntegrations(config: Config) {
  if (config.NODE_ENV !== 'production') return;
  const missing = INTEGRATION_KEYS.filter((key) => !config[key]);
  if (missing.length) throw new Error(`Production requires the real AI and Duitku adapters; missing: ${missing.join(', ')}`);
}
