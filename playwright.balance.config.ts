import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './tests/gesture-balance', use: { channel: 'chrome', baseURL: 'http://localhost:5191' }, webServer: { command: 'npm run dev -- --port 5191', url: 'http://localhost:5191', reuseExistingServer: true } });
