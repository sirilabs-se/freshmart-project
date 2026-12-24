import { loadTemplate } from '#lib/templates/registry.ts';
import type { LayoutLoad } from './$types';

// Loads the code of the store's own template only.
export const load: LayoutLoad = async ({ data }) => ({
	...data,
	template: await loadTemplate(data.templateName)
});
