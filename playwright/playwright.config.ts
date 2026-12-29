import { defineConfig } from '@playwright/test';

export default defineConfig({
  use: {
    permissions: ['clipboard-read'],
    headless: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },
  fullyParallel: true,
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
      testDir: './tests/integration',
      grepInvert: /@slow|@language/,
      dependencies: ['setup-test']
    },
    { name: 'integration-slow', testDir: './tests/integration', grep: /@slow/, dependencies: ['setup-test'] },
    {
      // changes the display language of the whole code-server, so it must not run together with other tests
      name: 'integration-language',
      testDir: './tests/integration',
      grep: /@language/,
      workers: 1,
      retries: 0
    },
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
