import { defineConfig } from '@playwright/test'

/** Браузерные тесты на локальном окружении (Docker API :8088). Описание — e2e/README.md. */
const PORT = 5199
export const baseURL = `http://127.0.0.1:${PORT}`

// npm run e2e:watch — видимое окно и пауза между действиями, мс.
const slowMo = Number(process.env.E2E_SLOWMO) || 0

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  globalSetup: './e2e/global-setup.js',
  fullyParallel: true,
  workers: 2,
  timeout: slowMo ? 180_000 : 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    channel: 'chrome', // установленный Chrome, отдельный браузер не скачиваем
    launchOptions: { slowMo },
    locale: 'ru-RU',
    viewport: { width: 1280, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORT}`,
    url: baseURL,
    // Свой сервер, а не открытый :5173 — чтобы .env с боевым адресом API не направил тесты на прод.
    reuseExistingServer: false,
    env: { VITE_API_BASE_URL: '/api', VITE_DEV_PROXY_TARGET: 'http://127.0.0.1:8088' },
  },
})
