// Who gets into /platform. handle sends a visitor to sign in, and each load function and form
// action asks again itself.
import { redirect, type RequestEvent } from '@sveltejs/kit';
import type { PlatformAdmin } from '#lib/server/modules/platform/index.ts';

const signInPath = '/platform/login';

export function requirePlatformAdmin({ locals }: RequestEvent): PlatformAdmin {
	if (!locals.platformAdmin) redirect(303, signInPath);
	return locals.platformAdmin;
}

/** The answer of handle to a request without a session. No form action runs for it. */
export function toPlatformSignIn(request: Request): Response {
	// A form sent by SvelteKit's script expects the result of an action.
	if (request.method === 'POST' && request.headers.has('x-sveltekit-action'))
		return Response.json({ type: 'redirect', status: 303, location: signInPath });
	return new Response(null, { status: 303, headers: { location: signInPath } });
}
