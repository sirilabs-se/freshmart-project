import { loadTemplate } from '#lib/templates/registry.ts';
import type { LayoutLoad } from './$types';

// An address with a slash at the end reaches handle, which finds the store before redirecting.
export const trailingSlash = 'ignore';

// Loads the code of the store's own template only.
export const load: LayoutLoad = async ({ data }) => ({
	...data,
	template: await loadTemplate(data.templateName)
});
