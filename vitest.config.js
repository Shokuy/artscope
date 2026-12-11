import { defineConfig } from 'vitest/config';

// Vitest runs only the unit tests; tests/e2e belongs to Playwright.
export default defineConfig({
  test: { include: ['tests/unit/**/*.test.js'] },
});
