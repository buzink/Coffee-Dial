import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests/playwright',
    timeout: 60_000,
    expect: {
        timeout: 15_000
    },
    use: {
        baseURL: 'http://127.0.0.1:4273',
        trace: 'retain-on-failure'
    },
    webServer: {
        command: 'npm run build:js && node scripts/serve-preview.mjs',
        url: 'http://127.0.0.1:4273/index.html',
        reuseExistingServer: false,
        timeout: 30_000
    }
});
