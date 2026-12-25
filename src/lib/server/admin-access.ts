// Who gets into /admin. Each admin load function and form action asks again itself.
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { signInAddress } from '#lib/server/require-account.ts';

type Resolve = Parameters<Handle>[0]['resolve'];

/**
 * A visitor is sent to sign in and a customer gets 403. No form action runs for either of them.
 * `asGet` is told about the request that stands in for the one that was made.
 */
export async function adminResponse(
	event: RequestEvent,
	resolve: Resolve,
	asGet: (request: Request) => void
): Promise<Response> {
	const { locals, request, url } = event;
	// A form sent by SvelteKit's script expects the result of an action.
	const fromScript = request.method === 'POST' && request.headers.has('x-sveltekit-action');

	if (!locals.account) {
		const location = signInAddress(url, request.method);
		if (fromScript) return Response.json({ type: 'redirect', status: 303, location });
		return new Response(null, { status: 303, headers: { location } });
	}
	if (locals.account.role !== 'customer') return resolve(event);

	if (fromScript) {
		const error = { message: 'Forbidden' };
		return Response.json({ type: 'error', status: 403, error }, { status: 403 });
	}
	if (event.isDataRequest || !request.headers.get('accept')?.includes('text/html'))
		return Response.json({ message: 'Forbidden' }, { status: 403 });

	// The "No access" page. It is asked for with GET, so that a posted form runs nothing.
	const get = new Request(request.url, { headers: request.headers });
	asGet(get);
	const response = await resolve({ ...event, request: get });
	return new Response(response.body, { status: 403, headers: response.headers });
}
