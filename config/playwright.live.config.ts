import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  outputDir: '../test-results/live',
  testDir: '../tests/e2e-live',
  // Real-service tests each own their temporary profile and port. CI remains serial by default.
  workers: process.env.LP_LIVE_PARALLEL === '1' ? 4 : 1,
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'live-desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'live-desktop-webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
