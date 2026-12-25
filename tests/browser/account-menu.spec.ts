// The account menu works before the page's script has run, and stays as the customer left it.
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { hashPassword } from '#lib/server/password-hash.ts';
import { platformPool } from '../db/connections.ts';
import { addStore } from '../db/stores.ts';
import { at } from './http.ts';
import { ready } from './ready.ts';

test('a menu opened while the page loads stays open, and closes after a link', async ({ page }) => {
	const platform = platformPool();
	const store = await addStore(platform, 'account-menu');
	const email = `${randomUUID()}@example.com`;
	const password = 'Abcdef1!';
	await platform.query("update tenant_settings set default_locale = 'en' where tenant_id = $1", [
		store.tenantId
	]);
	await platform.query(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role)
		values ($1, $2, $3, now(), 'customer')`,
		[store.tenantId, email, await hashPassword(password)]
	);
	await platform.end();
	const host = `${store.slug}.localhost`;
	await page.setExtraHTTPHeaders({ 'x-forwarded-proto': 'http', 'x-forwarded-for': randomUUID() });
	await page.goto(at(host, '/login'));
	await page.waitForLoadState('networkidle');
	await page.getByRole('textbox', { name: 'Email' }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await page.waitForURL(at(host, '/'));

	// The scripts wait until the menu is open.
	let release!: () => void;
	const opened = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.js', async (route) => {
		await opened;
		await route.continue();
	});
	await page.goto(at(host, '/'), { waitUntil: 'commit' });
	const menu = page.getByRole('button', { name: 'Account', exact: true });
	const signOut = page.getByRole('button', { name: 'Sign out', exact: true });
	await menu.click();
	await expect(signOut).toBeVisible();
	release();
	await ready(page);
	await expect(signOut).toBeVisible();

	await page.getByRole('link', { name: 'Profile', exact: true }).click();
	await expect(page).toHaveURL(at(host, '/account/profile'));
	await expect(signOut).toBeHidden();
});
