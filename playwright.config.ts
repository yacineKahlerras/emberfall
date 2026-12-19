// Playwright setup for the end-to-end smoke tests in e2e/: builds the game and boots the production bundle in a
// headless, muted Chrome. Run with `npm run test:e2e` (slower than the unit tests, so it is not part of `npm run check`).
import { defineConfig } from '@playwright/test';

const PORT = 5186;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // One browser for every test: Chrome compiles the game's shaders once (about 25 s with a fresh profile) and
  // reuses them, so each later boot takes about 6 s. More workers would each pay the first compile again.
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome', // the Chrome already installed on the machine: no browser download
    headless: true,
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--mute-audio'] },
  },
  webServer: {
    // the built bundle loads in seconds and never reloads mid-test the way the dev server's first visit can
    command: `npx vite build --logLevel error && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
