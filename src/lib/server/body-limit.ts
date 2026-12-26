// adapter-node has one limit for all requests, BODY_SIZE_LIMIT. It is raised for the pictures, so
// every other route keeps the 512 KB here.
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';

export const bodyBytes = 512 * 1024;
/** A picture of 10 MB and the form's other fields: BODY_SIZE_LIMIT=11M. */
export const uploadBodyBytes = 11 * 1024 * 1024;

const uploadRoutes = new Set([
	'/admin/products/new',
	'/admin/products/[id]',
	'/admin/categories/new',
	'/admin/categories/[id]',
	'/admin/products/import',
	'/admin/settings/brand'
]);

/** The body, or null if it is longer than the limit, whatever its length is said to be. */
async function readAtMost(
	request: Request,
	limit: number
): Promise<Uint8Array<ArrayBuffer> | null> {
	const chunks: Uint8Array[] = [];
	let length = 0;
	for await (const chunk of request.body!) {
		length += chunk.byteLength;
		if (length > limit) return null;
		chunks.push(chunk);
	}
	return new Uint8Array(Buffer.concat(chunks));
}

export function limitBody(
	tooLarge: (event: RequestEvent, upload: boolean) => Response | Promise<Response>
): Handle {
	return async ({ event, resolve }) => {
		const { request } = event;
		if (!request.body) return resolve(event);
		const upload = uploadRoutes.has(event.route.id ?? '');
		const said = Number(request.headers.get('content-length') ?? 0);
		if (said > (upload ? uploadBodyBytes : bodyBytes)) return tooLarge(event, upload);
		// An upload is left as a stream: the adapter stops it at its own limit.
		if (upload) return resolve(event);
		const body = await readAtMost(request, bodyBytes);
		if (!body) return tooLarge(event, false);
		const read = new Request(request.url, {
			method: request.method,
			headers: request.headers,
			body,
			signal: request.signal
		});
		return resolve({ ...event, request: read });
	};
}
