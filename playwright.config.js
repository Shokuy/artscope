import { defineConfig } from '@playwright/test';

// End-to-end tests: a real browser opens the app and presses it like a user.
// By default they use the real Art Institute of Chicago API (internet needed).
// MOCK_API=1 answers API requests from tests/e2e/mock.js instead (offline work).
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1, // one at a time: the API allows 60 requests a minute
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-results.json' }]],
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 1280, height: 800 },
    locale: 'ru-RU',
    trace: 'off',
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
});
