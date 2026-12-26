// Every admin load function and form action asks for the role itself: handle is not the only
// check. The routes are found from the files, so that a new one cannot be forgotten.
import { describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { requireOwner, requireStaff } from '#lib/server/require-account.ts';

// Nothing here reaches the database: the role is asked for before anything else.
vi.mock('#lib/server/db/index.ts', () => ({}));
vi.mock('#lib/server/modules/accounts/index.ts', () => ({}));
vi.mock('#lib/server/modules/ordering/index.ts', () => ({}));
vi.mock('#lib/server/modules/catalogue/index.ts', () => ({ productStatuses: ['draft'] }));
vi.mock('#lib/server/modules/tenancy/index.ts', () => ({}));
vi.mock('#lib/server/storage/image-url.ts', () => ({}));
vi.mock('#lib/server/storage/index.ts', () => ({}));

type Handler = (event: RequestEvent) => unknown;
type Module = Record<string, Handler | Record<string, Handler> | string>;

const views = Object.keys(import.meta.glob('./**/+page.svelte'));
const servers = import.meta.glob<Module>(['./**/+{page,layout}.server.ts', './**/+server.ts']);

const as = (role: 'customer' | 'staff' | 'owner') =>
	({
		locals: { account: { id: 'a', role }, store: { id: 's', name: 'Store' } },
		url: new URL('http://store.localhost/admin'),
		request: new Request('http://store.localhost/admin')
	}) as unknown as RequestEvent;

const refused = expect.objectContaining({ status: 403 }) as unknown;

/** What the function throws, also when it is async. */
async function thrownBy(run: () => unknown): Promise<unknown> {
	try {
		await run();
	} catch (thrown) {
		return thrown;
	}
}

describe('admin routes', () => {
	it('every page has a server file', () => {
		expect(views.length).toBeGreaterThan(0);
		for (const view of views)
			expect(servers).toHaveProperty([view.replace('.svelte', '.server.ts')]);
	});

	// The layout is left out: it shows a customer "No access".
	const guarded = Object.entries(servers).filter(([file]) => !file.endsWith('+layout.server.ts'));

	it.each(guarded)('%s refuses a customer', async (_file, load) => {
		const module = await load();
		const handlers: [string, Handler][] = Object.entries(module).flatMap(([name, value]) => {
			if (name === 'actions') return Object.entries(value as Record<string, Handler>);
			return typeof value === 'function' ? [[name, value]] : [];
		});
		expect(handlers.length).toBeGreaterThan(0);
		for (const [name, handler] of handlers)
			expect(await thrownBy(() => handler(as('customer'))), name).toEqual(refused);
	});
});

describe('what only owners may do', () => {
	const ownerOnly = [
		'./products/new/+page.server.ts',
		'./products/[id]/+page.server.ts',
		'./products/preview/+server.ts',
		'./products/import/+page.server.ts',
		'./products/import/template/+server.ts',
		'./settings/+page.server.ts',
		'./settings/brand/+page.server.ts',
		'./settings/delivery/+page.server.ts',
		'./settings/store/+page.server.ts',
		'./settings/staff/+page.server.ts',
		'./settings/pages/+page.server.ts',
		'./settings/pages/preview/+server.ts',
		'./settings/pages/[slug]/[locale]/+page.server.ts',
		'./categories/+page.server.ts',
		'./categories/new/+page.server.ts',
		'./categories/[id]/+page.server.ts',
		'./promo-codes/+page.server.ts',
		'./promo-codes/new/+page.server.ts',
		'./promo-codes/[id]/+page.server.ts'
	];

	it.each(ownerOnly)('%s refuses staff', async (file) => {
		const module = await servers[file]();
		const handlers = Object.entries(module).flatMap(([name, value]) => {
			if (name === 'actions') return Object.values(value as Record<string, Handler>);
			return typeof value === 'function' ? [value] : [];
		});
		expect(handlers.length).toBeGreaterThan(0);
		for (const handler of handlers)
			expect(await thrownBy(() => handler(as('staff')))).toEqual(refused);
	});
});

describe('requireStaff and requireOwner', () => {
	it('lets staff and owners into what staff may do', () => {
		expect(requireStaff(as('staff')).role).toBe('staff');
		expect(requireStaff(as('owner')).role).toBe('owner');
	});

	it('keeps staff out of what only owners may do', async () => {
		expect(requireOwner(as('owner')).role).toBe('owner');
		expect(await thrownBy(() => requireOwner(as('staff')))).toEqual(refused);
		expect(await thrownBy(() => requireOwner(as('customer')))).toEqual(refused);
	});
});
