// Every load function and form action under /platform asks for the admin itself: handle is not
// the only check. The routes are found from the files, so that a new one cannot be forgotten.
import { describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { toPlatformSignIn } from '#lib/server/platform-access.ts';

// Nothing here reaches the database: the admin is asked for before anything else.
vi.mock('$app/env/private', () => ({ PLATFORM_DOMAIN: 'localhost' }));
vi.mock('#lib/server/modules/platform/index.ts', () => ({}));
vi.mock('#lib/server/modules/tenancy/index.ts', () => ({}));
vi.mock('#lib/server/modules/accounts/index.ts', () => ({}));

type Handler = (event: RequestEvent) => unknown;
type Module = Record<string, Handler | Record<string, Handler> | string>;

const views = Object.keys(import.meta.glob('./**/+page.svelte'));
const servers = import.meta.glob<Module>(['./**/+{page,layout}.server.ts', './**/+server.ts']);

const signedOut = {
	locals: {},
	url: new URL('http://admin.localhost/platform'),
	request: new Request('http://admin.localhost/platform')
} as unknown as RequestEvent;

const toSignIn = expect.objectContaining({ status: 303, location: '/platform/login' }) as unknown;

/** What the function throws, also when it is async. */
async function thrownBy(run: () => unknown): Promise<unknown> {
	try {
		await run();
	} catch (thrown) {
		return thrown;
	}
}

describe('platform routes', () => {
	it('every page has a server file', () => {
		expect(views.length).toBeGreaterThan(0);
		for (const view of views)
			expect(servers).toHaveProperty([view.replace('.svelte', '.server.ts')]);
	});

	// The sign-in is the one route for a visitor.
	const guarded = Object.entries(servers).filter(([file]) => !file.startsWith('./login/'));

	it.each(guarded)('%s refuses a request without a session', async (_file, load) => {
		const module = await load();
		const handlers: [string, Handler][] = Object.entries(module).flatMap(([name, value]) => {
			if (name === 'actions') return Object.entries(value as Record<string, Handler>);
			return typeof value === 'function' ? [[name, value]] : [];
		});
		expect(handlers.length).toBeGreaterThan(0);
		for (const [name, handler] of handlers)
			expect(await thrownBy(() => handler(signedOut)), name).toEqual(toSignIn);
	});
});

describe('toPlatformSignIn', () => {
	it("redirects a page, and answers a form sent by the script with the redirect's result", async () => {
		const page = toPlatformSignIn(new Request('http://admin.localhost/platform'));
		expect([page.status, page.headers.get('location')]).toEqual([303, '/platform/login']);
		const form = toPlatformSignIn(
			new Request('http://admin.localhost/platform?/signOut', {
				method: 'POST',
				headers: { 'x-sveltekit-action': 'true' }
			})
		);
		expect(await form.json()).toEqual({
			type: 'redirect',
			status: 303,
			location: '/platform/login'
		});
	});
});
