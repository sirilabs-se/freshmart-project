// A product's address, suggested from its name. Runs in the browser too.

export const slugLength = 80;

/** Lower case letters, digits and single hyphens: `Äpplen Å & Ö` is `applen-a-o`. */
export const slugFrom = (name: string) =>
	name
		.toLowerCase()
		// å, ä and ö are letters with a mark, which this takes off.
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replaceAll('ø', 'o')
		.replaceAll('æ', 'ae')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+/, '')
		.slice(0, slugLength)
		.replace(/-+$/, '');

export const isSlug = (text: string) =>
	text.length <= slugLength && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(text);
