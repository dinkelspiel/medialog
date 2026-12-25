import { defineConfig, devices } from '@playwright/test';
import { PORT, serverEnv } from './e2e/environment';

const desktop = { viewport: { width: 1440, height: 900 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true };

/** Firefox has no phone to be, but it can have a finger for a pointer. */
const touch = { 'ui.primaryPointerCapabilities': 1, 'ui.allPointerCapabilities': 1 };

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  globalSetup: './e2e/setup.ts',
  use: { baseURL: `http://localhost:${PORT}`, timezoneId: 'Europe/Stockholm', locale: 'en-US', trace: 'retain-on-failure' },
  projects: [
    { name: 'chrome-1440', use: { ...devices['Desktop Chrome'], channel: 'chrome', ...desktop } },
    { name: 'chrome-390', use: { ...devices['Desktop Chrome'], channel: 'chrome', isMobile: true, ...phone } },
    { name: 'firefox-1440', use: { ...devices['Desktop Firefox'], ...desktop } },
    { name: 'firefox-390', use: { ...devices['Desktop Firefox'], ...phone, launchOptions: { firefoxUserPrefs: touch } } },
  ],
  webServer: {
    // In UTC, like the container: whatever takes the server's clock for the reader's shows up here.
    command: `node_modules/.bin/next start --port ${PORT}`,
    url: `http://localhost:${PORT}/auth/login`,
    env: { ...serverEnv(), NODE_ENV: 'production', TZ: 'UTC' },
    reuseExistingServer: false,
    stdout: 'ignore',
  },
});
