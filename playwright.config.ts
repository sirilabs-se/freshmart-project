import { defineConfig, devices } from '@playwright/test';

const port = 4173;
const origin = `http://localhost:${port}`;

export default defineConfig({
	testDir: 'tests/browser',
	forbidOnly: !!process.env.CI,
	retries: 0,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: { baseURL: origin, trace: 'retain-on-failure' },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	// The tests run against the built app, as it runs in production.
	webServer: {
		command: 'npm run build && node build',
		url: origin,
		env: { PORT: String(port), ORIGIN: origin, DEV_PAGES: 'true' },
		reuseExistingServer: false,
		timeout: 120_000
	}
});
