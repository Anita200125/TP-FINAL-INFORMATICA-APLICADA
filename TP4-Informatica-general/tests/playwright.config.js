// Configuracion de Playwright para pruebas de API + MariaDB y E2E en Chromium.
const path = require('node:path');
const { defineConfig } = require('@playwright/test');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const baseCruda = process.env.BASE_URL || 'http://localhost/TP4-Informatica-general/';
const baseURL = baseCruda.endsWith('/') ? baseCruda : baseCruda + '/';

module.exports = defineConfig({
    timeout: 30000,
    fullyParallel: false,
    workers: 1,
    retries: 0,
    reporter: [
        ['list'],
        ['html', { open: 'never' }],
    ],
    use: {
        baseURL,
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
    },
    projects: [
        {
            name: 'api',
            testDir: './api',
        },
        {
            name: 'e2e-chromium',
            testDir: './e2e',
            use: {
                browserName: 'chromium',
            },
        },
    ],
});
