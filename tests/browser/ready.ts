import { expect, type Page } from '@playwright/test';

/**
 * Waits until the page's script has taken over: a key pressed before that does nothing. The
 * header's cart, in either language, says from then on that it opens a dialog.
 */
export const ready = (page: Page, javaScriptEnabled = true) =>
	javaScriptEnabled
		? expect(
				page.getByRole('banner').getByRole('link', { name: /^(Cart|Varukorg), / })
			).toHaveAttribute('aria-haspopup', 'dialog')
		: Promise.resolve();
