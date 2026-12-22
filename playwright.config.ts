import { defineConfig, devices } from '@playwright/test';

// Runs against the production build served by `vite preview` with the real base
// path, so a broken `base` fails here instead of on GitHub Pages.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  fullyParallel: true,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: 'http://localhost:4174/papernotes/',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm build && pnpm preview --port 4174 --strictPort',
    url: 'http://localhost:4174/papernotes/',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  // Locally the installed Chrome is enough; CI installs Playwright's Chromium.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], ...(process.env.CI ? {} : { channel: 'chrome' }) } }],
});
