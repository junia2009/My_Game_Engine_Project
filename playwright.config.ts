import { defineConfig } from '@playwright/test'
export default defineConfig({
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
  },
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--enable-unsafe-swiftshader'],
    },
  },
  workers: 1,
})
