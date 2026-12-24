// SvelteKit would redirect /platform/ to /platform before handle runs, on every hostname, and so
// show that /platform exists. With 'ignore', handle decides: a plain 404 outside platform admin.
export const trailingSlash = 'ignore';
