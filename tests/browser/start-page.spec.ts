import { expect, test } from '@playwright/test';

test('the start page is in Swedish by default', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: 'Välkommen' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'sv');
});

test('the start page is in English with the language cookie', async ({
	page,
	context,
	baseURL
}) => {
	await context.addCookies([{ name: 'PARAGLIDE_LOCALE', value: 'en', url: baseURL! }]);
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: 'Welcome' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
