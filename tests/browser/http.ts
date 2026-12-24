// Plain HTTP requests to the built app with any Host header, for own domains and for checking
// headers exactly. Chromium sends every *.localhost address to this machine; own domains do not
// resolve, so they are reached through the Host header.
import http from 'node:http';
import { port } from '../../playwright.config.ts';

export type Reply = { status: number; headers: http.IncomingHttpHeaders; body: string };

export function request(
	host: string,
	path = '/',
	options: { method?: string; headers?: Record<string, string>; body?: string } = {}
): Promise<Reply> {
	return new Promise((resolve, reject) => {
		const req = http.request(
			{
				host: '127.0.0.1',
				port,
				path,
				method: options.method ?? 'GET',
				headers: { host: `${host}:${port}`, 'x-forwarded-proto': 'http', ...options.headers }
			},
			(res) => {
				let body = '';
				res.setEncoding('utf8');
				res.on('data', (chunk: string) => (body += chunk));
				res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
			}
		);
		req.on('error', reject);
		req.end(options.body);
	});
}

/** The address of a hostname on the test server. */
export const at = (host: string, path = '/') => `http://${host}:${port}${path}`;
