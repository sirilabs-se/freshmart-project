import { defineConfig, devices } from '@playwright/test';
import { testEnv } from './tests/db/env.ts';

export const port = 4173;
const origin = `http://localhost:${port}`;

export default defineConfig({
	testDir: 'tests/browser',
	forbidOnly: !!process.env.CI,
	// GitHub's machines have 4 processors; Playwright would use half of them.
	workers: process.env.CI ? 4 : undefined,
	// Four workers share GitHub's processors, so a single test runs slower there.
	timeout: process.env.CI ? 60_000 : 30_000,
	retries: 0,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	globalSetup: './tests/browser/global-setup.ts',
	use: {
		baseURL: origin,
		trace: 'retain-on-failure',
		// The built app reads the protocol from this header, as behind a proxy (README).
		extraHTTPHeaders: { 'x-forwarded-proto': 'http', 'x-forwarded-for': '192.0.2.1' }
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	// The tests run against the built app, as it runs in production, on the test database.
	// The server starts before globalSetup; it connects only at the first store request.
	webServer: {
		command: 'npm run build && node build',
		// A page that needs no database, so the server counts as started before the database is built.
		url: `${origin}/dev/components`,
		env: {
			PORT: String(port),
			DEV_PAGES: 'true',
			BODY_SIZE_LIMIT: '11M',
			STORAGE_DIR: 'node_modules/.storage-test',
			PLATFORM_DOMAIN: 'localhost',
			PROTOCOL_HEADER: 'x-forwarded-proto',
			// As behind a proxy: the limits count the address in this header.
			ADDRESS_HEADER: 'x-forwarded-for',
			DATABASE_APP_URL: testEnv.DATABASE_APP_URL ?? '',
			DATABASE_PLATFORM_URL: testEnv.DATABASE_PLATFORM_URL ?? '',
			// Never a real provider in a test.
			EMAIL_PROVIDER: 'preview',
			SMS_PROVIDER: 'preview'
		},
		reuseExistingServer: false,
		timeout: 120_000
	}
});
