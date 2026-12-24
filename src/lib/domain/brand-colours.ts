// Works out a store's shades from its brand and accent colour (ADR 4). The brand colour is
// `brand-800` and the accent `offer-400`. The other shades are adjusted until every text in the
// design reaches WCAG AA; a colour that cannot get there is refused. An empty colour keeps the
// template's own shades (src/lib/ui/theme.css).

type Rgb = [number, number, number];

const hexPattern = /^#[0-9a-f]{6}$/i;

const parse = (hex: string): Rgb =>
	[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)) as Rgb;
const toHex = (rgb: Rgb) =>
	`#${rgb.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;

const white = '#ffffff';
const black = '#000000';

/** `amount` of the first colour, the rest of the second. */
function mix(first: string, second: string, amount: number): string {
	const [a, b] = [parse(first), parse(second)];
	return toHex(a.map((part, i) => part * amount + b[i] * (1 - amount)) as Rgb);
}

function luminance(hex: string): number {
	const [r, g, b] = parse(hex).map((part) => {
		const c = part / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio of two colours, from 1 to 21. */
export function contrast(first: string, second: string): number {
	const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
	return (light + 0.05) / (dark + 0.05);
}

/** The template's colours that do not follow the store, needed to check the pairs. */
export const fixedColours = { white, ink: '#15231c', muted: '#55645c', danger: '#b42318' } as const;

/** The template's own shades, as in theme.css (a test keeps them equal). */
export const templateShades = {
	'brand-50': '#eef6f2',
	'brand-100': '#d8eae1',
	'brand-200': '#b3d4c5',
	'brand-600': '#1c6f56',
	'brand-700': '#145c47',
	'brand-800': '#0d4f3c',
	'brand-900': '#083a2c',
	'offer-100': '#fdefd0',
	'offer-400': '#f6b13d',
	'offer-800': '#86430b',
	page: '#f0fdfa',
	tile: '#f3f6f2'
} as const;

export type Shade = keyof typeof templateShades;
type Colour = Shade | keyof typeof fixedColours;

/** Every text and focus line in the design that depends on a store's colour. */
export const contrastPairs: readonly [text: Colour, background: Colour, minimum: 4.5 | 3][] = [
	['white', 'brand-600', 4.5],
	['white', 'brand-700', 4.5],
	['white', 'brand-800', 4.5],
	['white', 'brand-900', 4.5],
	['brand-100', 'brand-800', 4.5],
	['brand-100', 'brand-900', 4.5],
	['brand-600', 'white', 4.5],
	['brand-800', 'white', 4.5],
	['brand-800', 'brand-50', 4.5],
	['brand-800', 'brand-100', 4.5],
	['brand-800', 'page', 4.5],
	['brand-800', 'tile', 4.5],
	// The stepper's plus and minus, which are icons.
	['brand-800', 'brand-200', 3],
	['ink', 'brand-50', 4.5],
	['ink', 'brand-100', 4.5],
	['ink', 'page', 4.5],
	['ink', 'tile', 4.5],
	['muted', 'page', 4.5],
	['muted', 'tile', 4.5],
	['muted', 'brand-50', 4.5],
	['danger', 'page', 4.5],
	['danger', 'tile', 4.5],
	// Focus lines.
	['brand-600', 'page', 3],
	['brand-600', 'tile', 3],
	['brand-600', 'brand-50', 3],
	['ink', 'offer-400', 4.5],
	['ink', 'offer-100', 4.5],
	['offer-800', 'offer-100', 4.5],
	['offer-800', 'white', 4.5]
];

const colourOf = (name: Colour, shades: Record<Shade, string>) =>
	name in fixedColours ? fixedColours[name as keyof typeof fixedColours] : shades[name as Shade];

/** The pairs that do not reach their minimum with these shades. */
export function failingPairs(shades: Record<Shade, string>) {
	return contrastPairs.filter(
		([text, background, minimum]) =>
			contrast(colourOf(text, shades), colourOf(background, shades)) < minimum
	);
}

/**
 * The first mix from `amount` down to 0 that passes: `colour` mixed with `towards`, giving less
 * of `colour` at each step. At 0 it is `towards` itself.
 */
function adjust(colour: string, towards: string, amount: number, ok: (mixed: string) => boolean) {
	for (let step = Math.round(amount * 100); step > 0; step--) {
		const mixed = mix(colour, towards, step / 100);
		if (ok(mixed)) return mixed;
	}
	return towards;
}

function brandShades(brand: string) {
	// Lighter and darker shades: back towards the brand colour, or on to black, until readable.
	const brand600 = adjust(white, brand, 0.12, (c) => contrast(white, c) >= 4.5);
	const brand700 = adjust(white, brand, 0.06, (c) => contrast(white, c) >= 4.5);
	const brand900 = mix(brand, black, 0.75);
	// Tints behind text: as strong as the template's, or lighter until the text on them is readable.
	const tint = (amount: number, ok: (mixed: string) => boolean) => adjust(brand, white, amount, ok);
	const under =
		(...texts: string[]) =>
		(background: string) =>
			texts.every((text) => contrast(text, background) >= 4.5);
	const { ink, muted, danger } = fixedColours;
	return {
		'brand-50': tint(0.07, under(brand, ink, muted)),
		// Also text on the brand colour, where a lighter tint reads better.
		'brand-100': adjust(
			brand,
			white,
			0.16,
			(c) => contrast(c, brand) >= 4.5 && contrast(c, brand900) >= 4.5 && under(brand, ink)(c)
		),
		'brand-200': tint(0.31, (c) => contrast(brand, c) >= 3),
		'brand-600': brand600,
		'brand-700': brand700,
		'brand-800': brand,
		'brand-900': brand900,
		page: tint(0.04, under(brand, ink, muted, danger)),
		tile: tint(0.05, under(brand, ink, muted, danger))
	};
}

function accentShades(accent: string) {
	const offer100 = adjust(accent, white, 0.22, (c) => contrast(fixedColours.ink, c) >= 4.5);
	// The accent, darkened until readable as text.
	const offer800 = adjust(
		accent,
		black,
		0.55,
		(c) => contrast(c, offer100) >= 4.5 && contrast(c, white) >= 4.5
	);
	return { 'offer-100': offer100, 'offer-400': accent, 'offer-800': offer800 };
}

export type ColourName = 'brand' | 'accent';

/**
 * The shades that differ from the template for a store's two colours, and the colours that were
 * refused. A refused or badly written colour gives the template's own shades.
 */
export function storeShades(
	brandColor: string | null,
	accentColor: string | null
): { shades: Partial<Record<Shade, string>>; refused: ColourName[] } {
	let shades: Partial<Record<Shade, string>> = {};
	const refused: ColourName[] = [];

	const apply = (name: ColourName, colour: string | null, make: (hex: string) => typeof shades) => {
		if (!colour) return;
		if (hexPattern.test(colour)) {
			const made = make(colour.toLowerCase());
			if (failingPairs({ ...templateShades, ...shades, ...made }).length === 0) {
				shades = { ...shades, ...made };
				return;
			}
		}
		refused.push(name);
	};
	apply('brand', brandColor, brandShades);
	apply('accent', accentColor, accentShades);
	return { shades, refused };
}
