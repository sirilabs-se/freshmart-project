// Only the upload forms may send more than 512 KB.
import { describe, expect, it } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { bodyBytes, limitBody } from './body-limit.ts';

const handle = limitBody(() => new Response(null, { status: 413 }));

async function send(routeId: string, size: number, chunked = false) {
	const bytes = new Uint8Array(size);
	const body = chunked ? new Blob([bytes]).stream() : bytes;
	const request = new Request('http://a.localhost/x', {
		method: 'POST',
		body,
		headers: chunked ? {} : { 'content-length': String(size) },
		duplex: 'half'
	} as RequestInit);
	const event = { route: { id: routeId }, request } as unknown as RequestEvent;
	let received: number | null = null;
	const response = await handle({
		event,
		resolve: async (passed) => {
			received = (await passed.request.arrayBuffer()).byteLength;
			return new Response();
		}
	});
	return { status: response.status, received };
}

describe('limitBody', () => {
	it('refuses a long form on other pages, also without a stated length', async () => {
		for (const chunked of [false, true])
			expect(await send('/(shop)/checkout', bodyBytes + 1, chunked)).toEqual({
				status: 413,
				received: null
			});
		expect((await send('/(shop)/checkout', bodyBytes, true)).received).toBe(bodyBytes);
	});

	it('lets a picture through on the product form', async () => {
		expect((await send('/admin/products/[id]', 2 * bodyBytes)).received).toBe(2 * bodyBytes);
		expect((await send('/admin/products/new', 12 * 1024 * 1024)).status).toBe(413);
	});
});
