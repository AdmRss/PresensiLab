import { defineConfig } from 'vitest/config';

// Unit tests: no emulator, no network.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // The shared transformed-module cache leaked between unit and emulator runs and broke
    // the runner ("failed to find the runner"); the suites are small, so keep it off.
    fsModuleCache: false,
  },
});
