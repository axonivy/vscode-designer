import { defineConfig } from '@playwright/test';

export default defineConfig({
  use: {
    permissions: ['clipboard-read'],
    headless: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },
  workers: process.env.CI && process.platform !== 'win32' ? 4 : 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 40_000,
  retryStrategy: 'isolated',
  expect: { timeout: 30_000 },
  reporter: process.env.CI ? [['junit', { outputFile: 'report.xml' }], ['list']] : 'html',
  projects: [
    { name: 'setup-test', testMatch: /test\.setup\.ts/, testDir: './tests' },
    {
      name: 'integration',
      workers: process.env.CI && process.platform !== 'win32' ? 3 : 1,
      testDir: './tests/integration',
      grepInvert: /@slow/,
      dependencies: ['setup-test']
    },
    { name: 'integration-slow', testDir: './tests/integration', workers: 1, grep: /@slow/, dependencies: ['setup-test'] },
    {
      name: 'performance',
      testDir: './tests/performance',
      timeout: 130_000,
      expect: { timeout: 120_000 },
      dependencies: ['setup-test'],
      workers: 1,
      retries: 0
    },
    { name: 'screenshots', testDir: './tests/screenshots', retries: 0, workers: 1, dependencies: ['setup-test'] }
  ]
});
