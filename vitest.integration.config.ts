import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

/** Controlled operational test of the operations bot against a throw-away local PostgreSQL (npm run test:ops). */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'server-only': fileURLToPath(new URL('./tests/unit/stubs/server-only.ts', import.meta.url)),
    },
  },
  test: { environment: 'node', include: ['tests/integration/**/*.test.ts'], testTimeout: 60_000, hookTimeout: 180_000, fileParallelism: false },
});
