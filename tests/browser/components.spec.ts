import { expect, test, type Page } from '@playwright/test';

const page_ = '/dev/components';

/** Moves keyboard focus to a button, as Tab would, without depending on the page's order. */
async function focusButton(page: Page, name: string) {
	const button = page.getByRole('button', { name, exact: true });
	await button.focus();
	await expect(button).toBeFocused();
	return button;
}

test.describe('Dialog and Panel', () => {
	for (const [opener, title] of [
		['Open dialog', 'New list'],
		['Open left panel', 'Menu'],
		['Open right panel', 'Your cart']
	] as const) {
		test(`${opener}: opens and closes with the keyboard, and focus returns`, async ({ page }) => {
			await page.goto(page_);
			const button = await focusButton(page, opener);

			await page.keyboard.press('Enter');
			const dialog = page.getByRole('dialog', { name: title });
			await expect(dialog).toBeVisible();
			// Focus moves into the dialog.
			await expect(dialog.locator(':focus')).toHaveCount(1);

			await page.keyboard.press('Escape');
			await expect(dialog).toBeHidden();
			await expect(button).toBeFocused();

			// The close button works with the keyboard too.
			await page.keyboard.press('Enter');
			await expect(dialog).toBeVisible();
			await dialog.getByRole('button', { name: 'Stäng' }).focus();
			await page.keyboard.press('Enter');
			await expect(dialog).toBeHidden();
			await expect(button).toBeFocused();
		});
	}

	test('a click outside closes the dialog', async ({ page }) => {
		await page.goto(page_);
		await page.getByRole('button', { name: 'Open dialog', exact: true }).click();
		const dialog = page.getByRole('dialog', { name: 'New list' });
		await expect(dialog).toBeVisible();
		await page.mouse.click(5, 5);
		await expect(dialog).toBeHidden();
	});

	test('selecting text and letting go outside does not close the dialog', async ({ page }) => {
		await page.goto(page_);
		await page.getByRole('button', { name: 'Open dialog', exact: true }).click();
		const dialog = page.getByRole('dialog', { name: 'New list' });
		const field = dialog.getByLabel('List name');
		await field.fill('Weekly basics');

		const box = (await field.boundingBox())!;
		await page.mouse.move(box.x + 10, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(5, 5, { steps: 5 });
		await page.mouse.up();
		// Check `open`, not visibility: a closed dialog stays visible while it fades out.
		await expect(dialog).toHaveJSProperty('open', true);
		await page.waitForTimeout(400);
		await expect(dialog).toBeVisible();
	});
});

test('a field with an error is marked invalid and described by the error', async ({ page }) => {
	await page.goto(page_);
	const email = page.getByLabel('Email address');
	await expect(email).toHaveAttribute('aria-invalid', 'true');
	await expect(email).toHaveAccessibleDescription(
		'We send the order confirmation here. Enter an email address such as name@example.com'
	);
	await expect(page.getByLabel('Name', { exact: true })).not.toHaveAttribute('aria-invalid');
});

test('a password can be shown and hidden', async ({ page }) => {
	await page.goto(page_);
	const password = page.getByLabel('Password', { exact: true });
	await expect(password).toHaveAttribute('type', 'password');

	await page.getByRole('button', { name: 'Visa lösenord' }).first().click();
	await expect(password).toHaveAttribute('type', 'text');

	await page.getByRole('button', { name: 'Dölj lösenord' }).click();
	await expect(password).toHaveAttribute('type', 'password');
});

test('a toast shows above an open dialog and is read out', async ({ page }) => {
	await page.goto(page_);
	const message = 'Apples added to cart';
	// The visible toast is the box around its close button.
	const close = page.getByRole('button', { name: 'Stäng meddelandet' });
	const toast = close.locator('xpath=..');
	// Compare only the inside: the page behind shows in the rounded corners.
	const inside = async () => {
		const box = (await toast.boundingBox())!;
		const clip = { x: box.x + 12, y: box.y + 12, width: box.width - 24, height: box.height - 24 };
		return page.screenshot({ clip });
	};

	// First without a dialog: the toast as it should look.
	await page.getByRole('button', { name: 'Show a message', exact: true }).click();
	await expect(toast).toContainText(message);
	await page.waitForTimeout(500); // the slide-in animation
	const alone = await inside();
	await close.click();
	await expect(toast).toBeHidden();

	// With a dialog open, the message is read out from inside the dialog, because the rest of the
	// page is inert. The toast must look the same: under the dimmed backdrop it would be darker.
	await page.getByRole('button', { name: 'Open dialog', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'New list' });
	await dialog.getByRole('button', { name: 'Show a message' }).click();
	await expect(dialog.getByRole('status')).toHaveText(message);
	await page.waitForTimeout(500);
	expect((await inside()).equals(alone)).toBe(true);

	// It goes by itself after 5 seconds.
	await expect(toast).toBeHidden({ timeout: 7000 });
	await expect(dialog.getByRole('status')).toHaveText('');
});

test('closing a toast moves the focus to the main content', async ({ page }) => {
	await page.goto(page_);
	await page.getByRole('button', { name: 'Show a message', exact: true }).click();
	await page.getByRole('button', { name: 'Stäng meddelandet' }).click();
	await expect(page.getByRole('main')).toBeFocused();
});

test('the same message twice is read out twice', async ({ page }) => {
	await page.goto(page_);
	const show = page.getByRole('button', { name: 'Show a message', exact: true });
	const status = page.getByRole('status');

	await show.click();
	await expect(status).toHaveText('Apples added to cart');
	const first = await status.locator('span').elementHandle();

	// The live region gets a new element, which screen readers announce, even with the same text.
	await show.click();
	await expect(status).toHaveText('Apples added to cart');
	expect(await first.evaluate((element) => element.isConnected)).toBe(false);
});

test('a toast that is showing stays above a dialog opened after it', async ({ page }) => {
	await page.goto(page_);
	const close = page.getByRole('button', { name: 'Stäng meddelandet' });
	const toast = close.locator('xpath=..');
	const inside = async () => {
		const box = (await toast.boundingBox())!;
		const clip = { x: box.x + 12, y: box.y + 12, width: box.width - 24, height: box.height - 24 };
		return page.screenshot({ clip });
	};

	await page.getByRole('button', { name: 'Show a message', exact: true }).click();
	await page.waitForTimeout(500); // the slide-in animation
	const alone = await inside();

	await page.getByRole('button', { name: 'Open dialog', exact: true }).click();
	await expect(page.getByRole('dialog', { name: 'New list' })).toBeVisible();
	await page.waitForTimeout(500); // the dialog's fade-in
	expect((await inside()).equals(alone)).toBe(true);
});

test('the built-in texts change with the language', async ({ page, context, baseURL }) => {
	await page.goto(page_);
	await expect(page.getByRole('button', { name: 'Visa lösenord' }).first()).toBeVisible();

	await context.addCookies([{ name: 'PARAGLIDE_LOCALE', value: 'en', url: baseURL! }]);
	await page.reload();
	await expect(page.getByRole('button', { name: 'Show password' }).first()).toBeVisible();
	await page.getByRole('button', { name: 'Open dialog', exact: true }).click();
	await expect(page.getByRole('dialog').getByRole('button', { name: 'Close' })).toBeVisible();
});
