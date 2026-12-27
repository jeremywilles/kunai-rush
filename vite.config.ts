import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  server: { port: 5188, strictPort: true },
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 300000 },
});
