import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/routes',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  reporter: 'list',
  outputDir: '.evidence/route-build/test-output',
  use: { channel: 'chrome', trace: 'retain-on-failure' },
});
