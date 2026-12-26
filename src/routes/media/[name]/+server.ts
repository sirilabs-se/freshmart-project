// A store's uploaded pictures. The store comes from the hostname, so one store's picture is not
// found on another's address. A name never changes what it holds.
import { error } from '@sveltejs/kit';
import { storage } from '#lib/server/storage/index.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params }) => {
	if (!locals.store || !/^[0-9a-f]{32}-((400|1200)\.webp|(32|180|192)\.png)$/.test(params.name))
		error(404);
	const bytes = await storage.read(`${locals.store.id}/${params.name}`);
	if (!bytes) error(404);
	return new Response(bytes, {
		headers: {
			'content-type': params.name.endsWith('.png') ? 'image/png' : 'image/webp',
			'cache-control': 'public, max-age=31536000, immutable',
			'x-content-type-options': 'nosniff'
		}
	});
};
