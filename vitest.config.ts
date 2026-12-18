import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';

import { nodeIconsPlugin } from './plugins/node-icons';

export default defineConfig({
  plugins: [nodeIconsPlugin()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    // On high-core Windows hosts, concurrent jsdom workers can starve the
    // interactive form tests. Keep the normal per-test timeout.
    maxWorkers:
      process.platform === 'win32' && availableParallelism() >= 12 ? 6 : undefined,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'plugins/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
