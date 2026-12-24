import { defineParams } from '@sveltejs/kit/params';
import { isContentSlug } from '#lib/domain/content-pages.ts';

export const params = defineParams({
	contentPage: (param) => (isContentSlug(param) ? param : undefined)
});
