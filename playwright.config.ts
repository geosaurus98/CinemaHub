import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  timeout: 30000,
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH ?? undefined }, baseURL: 'http://localhost:3100', timezoneId: 'Pacific/Auckland', locale: 'en-NZ' },
  webServer: { command: 'npm run build && npx next start -p 3100', port: 3100, reuseExistingServer: true, timeout: 240000 },
});
