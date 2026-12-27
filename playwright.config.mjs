import { defineConfig, devices } from '@playwright/test';

const PORT = 8791;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    // Times are read in the device's own zone; the tests pin the one the app is used in.
    timezoneId: 'Australia/Sydney',
    locale: 'en-AU',
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'phone', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
    { name: 'pc', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    {
      command: `node scripts/serve.mjs ${PORT}`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: false,
    },
  ],
});
