import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
    launchOptions: {
      executablePath: '/usr/bin/chromium',
    },
  },
  webServer: [
    {
      command: 'DATABASE_URL=postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai npm run dev:api',
      port: 8787,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'npm run dev:web',
      port: 5173,
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
});
