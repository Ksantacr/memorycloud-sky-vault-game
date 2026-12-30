import { defineConfig } from '@playwright/test'

const offlineEnv = {
  ...process.env,
  VITE_SCORES_URL: '',
  VITE_GLOBAL_VAULT: '',
}

export default defineConfig({
  testDir: 'tests/browser',
  workers: 2,
  fullyParallel: true,
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:4180',
    serviceWorkers: 'block',
    hasTouch: true,
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: [
    {
      command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4180 --strictPort',
      url: 'http://127.0.0.1:4180',
      reuseExistingServer: false,
      env: offlineEnv,
    },
    {
      command:
        'npm run build -- --base=/memorycloud/ --outDir dist-subpath && npm run preview -- --base=/memorycloud/ --outDir dist-subpath --host 127.0.0.1 --port 4181 --strictPort',
      url: 'http://127.0.0.1:4181/memorycloud/',
      reuseExistingServer: false,
      env: offlineEnv,
    },
  ],
})
