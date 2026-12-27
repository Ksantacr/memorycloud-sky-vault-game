import { defineConfig } from '@playwright/test'

export default defineConfig({
  workers: 1,
  timeout: 120_000,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    viewport: { width: 960, height: 640 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
})
