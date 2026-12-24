import { describe, expect, it } from 'vitest';
import { createCartSync } from './cart-sync.ts';

describe('the cart in the browser', () => {
	it('sends the next request only when the one before has answered', async () => {
		const shown: number[] = [];
		const sync = createCartSync({ readAt: 0 }, (cart) => shown.push(cart.readAt));
		const sent: string[] = [];
		let answerFirst = () => {};
		const first = sync.ask(() => {
			sent.push('first');
			return new Promise<{ cart: { readAt: number } }>((done) => {
				answerFirst = () => done({ cart: { readAt: 1 } });
			});
		});
		const second = sync.ask(() => {
			sent.push('second');
			return Promise.resolve({ cart: { readAt: 2 } });
		});

		await Promise.resolve();
		expect(sent).toEqual(['first']);
		answerFirst();
		await Promise.all([first, second]);
		expect(sent).toEqual(['first', 'second']);
		expect(shown).toEqual([1, 2]);
	});

	it('never puts an older cart over a newer one', async () => {
		const shown: number[] = [];
		const sync = createCartSync({ readAt: 5 }, (cart) => shown.push(cart.readAt));
		sync.adopt({ readAt: 9 });
		sync.adopt({ readAt: 8 });
		await sync.ask(() => Promise.resolve({ cart: { readAt: 7 } }));
		expect(shown).toEqual([9]);
	});

	it('takes "no cart" from a page, unless a question is out', async () => {
		const shown: number[] = [];
		const sync = createCartSync({ readAt: 5 }, (cart) => shown.push(cart.readAt));
		// Signed out: the next page has no cart.
		sync.adopt({ readAt: 0 });
		const adding = sync.ask(() => Promise.resolve({ cart: { readAt: 7 } }));
		sync.adopt({ readAt: 0 });
		await adding;
		expect(shown).toEqual([0, 7]);
	});

	it('goes on after a request that failed', async () => {
		const sync = createCartSync({ readAt: 0 }, () => {});
		expect(await sync.ask(() => Promise.reject(new Error('offline')))).toBeNull();
		expect(await sync.ask(() => Promise.resolve({ cart: { readAt: 1 } }))).toEqual({
			cart: { readAt: 1 }
		});
	});
});
