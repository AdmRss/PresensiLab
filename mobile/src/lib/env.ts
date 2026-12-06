import { z } from 'zod';

// Client configuration. Only public values belong here: anything prefixed EXPO_PUBLIC_
// is inlined into the app bundle. Server secrets (service account, Duitku keys, AI keys)
// must never be added to the mobile app.

const envSchema = z.object({
  firebase: z.object({
    apiKey: z.string().min(1),
    authDomain: z.string().min(1),
    projectId: z.string().min(1),
    storageBucket: z.string().min(1),
    messagingSenderId: z.string().min(1),
    appId: z.string().min(1),
  }),
  apiBaseUrl: z.url(),
  useEmulators: z.boolean(),
  emulatorHost: z.string().min(1),
});

export type AppEnv = z.infer<typeof envSchema>;

export type RawEnv = Record<string, string | undefined>;

export function parseEnv(raw: RawEnv): AppEnv {
  const result = envSchema.safeParse({
    firebase: {
      apiKey: raw.EXPO_PUBLIC_FIREBASE_API_KEY,
      authDomain: raw.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: raw.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: raw.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: raw.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: raw.EXPO_PUBLIC_FIREBASE_APP_ID,
    },
    apiBaseUrl: raw.EXPO_PUBLIC_API_BASE_URL,
    useEmulators: raw.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === 'true',
    // 10.0.2.2 is the host machine as seen from the Android emulator.
    emulatorHost: raw.EXPO_PUBLIC_EMULATOR_HOST || '10.0.2.2',
  });
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid mobile configuration (${fields}). Copy mobile/.env.example to mobile/.env and fill it in.`);
  }
  return result.data;
}

// Each variable must be referenced statically so Expo can inline it at build time.
export function readEnv(): AppEnv {
  return parseEnv({
    EXPO_PUBLIC_FIREBASE_API_KEY: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    EXPO_PUBLIC_FIREBASE_APP_ID: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL,
    EXPO_PUBLIC_USE_FIREBASE_EMULATORS: process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS,
    EXPO_PUBLIC_EMULATOR_HOST: process.env.EXPO_PUBLIC_EMULATOR_HOST,
  });
}
