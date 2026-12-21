import { defineConfig } from '@playwright/test'
const software = process.env.STARK_SOFTWARE_GL === '1'
export default defineConfig({
  timeout: software ? 120000 : 30000,
  expect: { timeout: software ? 45000 : 5000 },
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
  },
  use: {
    deviceScaleFactor: software ? 0.5 : 1,
    baseURL: 'http://localhost:4173',
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--enable-unsafe-swiftshader'],
    },
  },
  workers: 1,
})
