// The language: Swedish by default, English with the language cookie. Checked on a store's
// pages, because the start page is now on a store hostname and shows the store's name.
import { expect, test } from '@playwright/test';
import type pg from 'pg';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at } from './http.ts';

let platform: pg.Pool;
let store: TestStore;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'start');
});
test.afterAll(async () => {
	await platform.end();
});

test('the store pages are in Swedish by default', async ({ page }) => {
	await page.goto(at(`${store.slug}.localhost`));
	await expect(page.getByRole('heading', { level: 1, name: store.name })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'sv');

	await page.goto(at(`${store.slug}.localhost`, '/no-such-page'));
	await expect(page.getByRole('heading', { level: 1, name: 'Sidan finns inte' })).toBeVisible();
});

test('the store pages are in English with the language cookie', async ({ page, context }) => {
	const url = at(`${store.slug}.localhost`);
	await context.addCookies([{ name: 'PARAGLIDE_LOCALE', value: 'en', url }]);
	await page.goto(url);
	await expect(page.getByRole('heading', { level: 1, name: store.name })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');

	await page.goto(at(`${store.slug}.localhost`, '/no-such-page'));
	await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
});
