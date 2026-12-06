import { defineConfig } from 'vitest/config';

// Emulator tests: run through `npm run test:emulator` (firebase emulators:exec sets
// FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST). Files run one at a time because
// they share one emulator.
export default defineConfig({
  test: {
    include: ['tests/emulator/**/*.test.ts'],
    environment: 'node',
    // The shared transformed-module cache leaked between unit and emulator runs and broke
    // the runner ("failed to find the runner"); the suites are small, so keep it off.
    fsModuleCache: false,
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
