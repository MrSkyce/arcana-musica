import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  // Each worker has its own server and its own data.
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['./scenario-reporter.ts']],
  use: {
    // The browser already installed: nothing to download.
    channel: 'chrome',
    launchOptions: {
      // Anything that is not simulated fails, instead of reaching a real service.
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'],
    },
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    actionTimeout: 7_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
