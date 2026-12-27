import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tests/*.report.ts'], testTimeout: 600000 } });
