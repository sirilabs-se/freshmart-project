import type { LayoutServerLoad } from './$types';

// The store's name, for the start page and the error page. Empty on platform admin.
export const load: LayoutServerLoad = ({ locals }) => ({ storeName: locals.store?.name ?? null });
