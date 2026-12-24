// The seedling that stands in for a logo and a favicon until a store uploads its own.
// Seedling icon: Font Awesome Free 6.4.0, https://fontawesome.com, licence CC BY 4.0
export const seedlingPath =
	'M512 32c0 113.6-84.6 207.5-194.2 222c-7.1-53.4-30.6-101.6-65.3-139.3C290.8 46.3 364 0 448 0h32c17.7 0 32 14.3 32 32zM0 96C0 78.3 14.3 64 32 64H64c123.7 0 224 100.3 224 224v32V480c0 17.7-14.3 32-32 32s-32-14.3-32-32V320C100.3 320 0 219.7 0 96z';

/** The favicon as an address: a white seedling on a square of `colour`. */
export function seedlingFavicon(colour: string): string {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="${colour}"/><path fill="white" transform="translate(12 12) scale(.046875)" d="${seedlingPath}"/></svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
