// The sample categories and products. FreshMart's come from docs/design/assets/data.js, without
// ratings and reviews; ingredients and allergens are made up. Texts are in each store's language.
// Prices are in öre. `wasOre` in the design is the normal price, and `priceOre` then an offer.
import type { AllergenCode } from '../../../src/lib/domain/allergens.ts';
import type { NetUnit } from '../../../src/lib/domain/prices.ts';

export type SampleProduct = {
	/** A drawing in static/sample/, when it is not named like the slug. */
	picture?: string;
	slug: string;
	name: string;
	category: string;
	type: string;
	description: string;
	storage: string;
	/** A single-ingredient product has none. */
	ingredients?: string;
	/** Left out only for goods that are not food, and drafts. */
	allergens?: AllergenCode[];
	originCountry?: string;
	quantity: [number, NetUnit];
	priceOre: number;
	wasOre?: number;
	/** Units ordered in 30 days, so that "Most popular" shows something. */
	popularity?: number;
	isOrganic?: boolean;
	isFeatured?: boolean;
	isOutOfStock?: boolean;
	status?: 'draft' | 'archived';
	/** Food unless stated. */
	vatClass?: 'standard';
};

export type SampleCategory = { slug: string; name: string; intro: string; picture?: string };

export type SampleCatalogue = { categories: SampleCategory[]; products: SampleProduct[] };

const freshmart: SampleCatalogue = {
	categories: [
		{
			slug: 'produce',
			picture: 'carrots',
			name: 'Fresh produce',
			intro: 'Fruit and vegetables, picked ripe and packed the same day.'
		},
		{
			slug: 'meat',
			picture: 'salmon',
			name: 'Meat & seafood',
			intro: 'From the counter, cut and packed to order.'
		},
		{
			slug: 'dairy',
			picture: 'milk',
			name: 'Dairy & eggs',
			intro: 'Milk, yoghurt, cheese and eggs from Swedish farms.'
		},
		{ slug: 'bakery', picture: 'bread', name: 'Bakery', intro: 'Baked this morning in Stockholm.' },
		{
			slug: 'pantry',
			picture: 'coffee',
			name: 'Pantry',
			intro: 'The basics worth keeping at home.'
		},
		{
			slug: 'beverages',
			picture: 'juice',
			name: 'Beverages',
			intro: 'Juice, water and soft drinks.'
		},
		{ slug: 'frozen', picture: 'peas', name: 'Frozen', intro: 'Frozen within hours of harvest.' }
	],
	products: [
		{
			slug: 'apples',
			name: 'Honeycrisp apples',
			category: 'produce',
			type: 'Fruit',
			quantity: [1000, 'g'],
			priceOre: 3990,
			wasOre: 4990,
			originCountry: 'SE',
			isOrganic: true,
			allergens: [],
			description:
				'Crisp, juicy and sweet with a little acidity. Good for lunch boxes and for baking.',
			storage: 'In the fridge, up to 3 weeks'
		},
		{
			slug: 'spinach',
			popularity: 9,
			name: 'Baby spinach',
			category: 'produce',
			type: 'Vegetables',
			quantity: [200, 'g'],
			priceOre: 2490,
			originCountry: 'SE',
			isOrganic: true,
			allergens: [],
			description:
				'Small, tender leaves, washed and ready to eat. Use it raw in salads or stir it into warm dishes.',
			storage: 'In the fridge, up to 5 days'
		},
		{
			slug: 'carrots',
			name: 'Carrots',
			category: 'produce',
			type: 'Vegetables',
			quantity: [1000, 'g'],
			priceOre: 1890,
			originCountry: 'SE',
			isOrganic: true,
			allergens: [],
			description: 'Sweet, crunchy carrots grown in Swedish soil. Good raw, roasted or in soup.',
			storage: 'In the fridge, up to 3 weeks'
		},
		{
			slug: 'tomatoes',
			popularity: 31,
			name: 'Vine tomatoes',
			category: 'produce',
			type: 'Vegetables',
			quantity: [500, 'g'],
			priceOre: 2990,
			originCountry: 'NL',
			allergens: [],
			description: 'Ripened on the vine for more flavour. Good in salads and quick pasta sauces.',
			storage: 'At room temperature, up to 1 week'
		},
		{
			slug: 'avocados',
			name: 'Ripe avocados',
			category: 'produce',
			type: 'Fruit',
			quantity: [2, 'piece'],
			priceOre: 3490,
			originCountry: 'ES',
			allergens: [],
			description: 'Ready to eat today, with a smooth and buttery texture.',
			storage: 'At room temperature, then in the fridge for 2 days'
		},
		{
			slug: 'peppers',
			name: 'Sweet peppers',
			category: 'produce',
			type: 'Vegetables',
			quantity: [3, 'piece'],
			priceOre: 3490,
			wasOre: 4290,
			originCountry: 'ES',
			allergens: [],
			description:
				'One red, one yellow and one green pepper. Sweet when roasted, crunchy when raw.',
			storage: 'In the fridge, up to 10 days'
		},
		{
			slug: 'broccoli',
			name: 'Broccoli',
			category: 'produce',
			type: 'Vegetables',
			quantity: [400, 'g'],
			priceOre: 2290,
			originCountry: 'SE',
			isOrganic: true,
			allergens: [],
			description: 'Firm green heads with a mild taste. Steam for four minutes to keep the bite.',
			storage: 'In the fridge, up to 1 week'
		},
		{
			slug: 'bananas',
			popularity: 42,
			name: 'Bananas',
			category: 'produce',
			type: 'Fruit',
			quantity: [1000, 'g'],
			priceOre: 2690,
			originCountry: 'EC',
			isOrganic: true,
			allergens: [],
			description: 'Yellow with a hint of green, so they last through the week.',
			storage: 'At room temperature, up to 5 days'
		},
		{
			slug: 'strawberries',
			name: 'Strawberries',
			category: 'produce',
			type: 'Fruit',
			quantity: [500, 'g'],
			priceOre: 4990,
			wasOre: 5990,
			originCountry: 'SE',
			isFeatured: true,
			allergens: [],
			description: 'Picked the same morning and packed by hand. Sweet enough to eat as they are.',
			storage: 'In the fridge, up to 2 days'
		},
		{
			slug: 'potatoes',
			popularity: 18,
			name: 'New potatoes',
			category: 'produce',
			type: 'Vegetables',
			quantity: [2000, 'g'],
			priceOre: 3290,
			originCountry: 'SE',
			allergens: [],
			description: 'Thin-skinned potatoes that keep their shape. Just rinse and boil.',
			storage: 'Dark and cool, up to 2 weeks'
		},
		{
			slug: 'cucumber',
			name: 'Cucumber',
			category: 'produce',
			type: 'Vegetables',
			quantity: [350, 'g'],
			priceOre: 1690,
			originCountry: 'SE',
			allergens: [],
			description: 'Fresh and crunchy with a thin skin, so there is no need to peel.',
			storage: 'In the fridge, up to 1 week'
		},
		{
			slug: 'lemons',
			name: 'Lemons',
			category: 'produce',
			type: 'Fruit',
			quantity: [4, 'piece'],
			priceOre: 2190,
			originCountry: 'IT',
			isOrganic: true,
			allergens: [],
			description: 'Unwaxed lemons, so you can use both the juice and the zest.',
			storage: 'In the fridge, up to 4 weeks'
		},
		{
			slug: 'salmon',
			name: 'Salmon fillet',
			category: 'meat',
			type: 'Fish',
			quantity: [500, 'g'],
			priceOre: 12900,
			originCountry: 'NO',
			isFeatured: true,
			allergens: ['fish'],
			description: 'Boneless fillet with the skin on, cut to order at our counter.',
			storage: 'In the fridge, up to 2 days'
		},
		{
			slug: 'milk',
			name: 'Whole milk',
			category: 'dairy',
			type: 'Milk',
			quantity: [1000, 'ml'],
			priceOre: 1790,
			originCountry: 'SE',
			isOrganic: true,
			ingredients: 'Pasteurised whole MILK',
			allergens: ['milk'],
			description: 'Full-flavoured whole milk with 3 percent fat, from organic Swedish farms.',
			storage: 'In the fridge, use within 5 days of opening'
		},
		{
			slug: 'eggs',
			name: 'Free-range eggs',
			category: 'dairy',
			type: 'Eggs',
			quantity: [12, 'piece'],
			priceOre: 4490,
			originCountry: 'SE',
			isFeatured: true,
			allergens: ['eggs'],
			description: 'Twelve medium eggs from hens that roam outdoors.',
			storage: 'In the fridge, up to 4 weeks'
		},
		{
			slug: 'yoghurt',
			name: 'Greek yoghurt',
			category: 'dairy',
			type: 'Yoghurt',
			quantity: [500, 'g'],
			priceOre: 3290,
			originCountry: 'GR',
			ingredients: 'Pasteurised MILK, CREAM, live cultures',
			allergens: ['milk'],
			description: 'Thick and creamy with 10 percent fat. Good with berries or in cold sauces.',
			storage: 'In the fridge, use within 5 days of opening'
		},
		{
			slug: 'bread',
			name: 'Sourdough loaf',
			category: 'bakery',
			type: 'Bread',
			quantity: [700, 'g'],
			priceOre: 5490,
			originCountry: 'SE',
			isFeatured: true,
			ingredients: 'WHEAT flour, water, RYE sourdough, salt',
			allergens: ['gluten'],
			description: 'Naturally leavened for 24 hours and baked on stone, with a crisp crust.',
			storage: 'At room temperature, up to 4 days'
		},
		{
			slug: 'coffee',
			name: 'Dark roast coffee',
			category: 'pantry',
			type: 'Coffee',
			quantity: [450, 'g'],
			priceOre: 6990,
			wasOre: 7990,
			originCountry: 'CO',
			isOrganic: true,
			allergens: [],
			description: 'Dark roasted whole beans with notes of cocoa and toasted nuts.',
			storage: 'Dry and airtight, up to 6 months'
		},
		{
			slug: 'juice',
			name: 'Orange juice',
			category: 'beverages',
			type: 'Juice',
			quantity: [1000, 'ml'],
			priceOre: 2990,
			wasOre: 3690,
			originCountry: 'ES',
			ingredients: 'Orange juice with pulp',
			allergens: [],
			description: 'Pressed from ripe oranges, with pulp and no added sugar.',
			storage: 'In the fridge, use within 4 days of opening'
		},
		{
			slug: 'water',
			name: 'Sparkling water',
			category: 'beverages',
			type: 'Water',
			quantity: [1500, 'ml'],
			priceOre: 1490,
			originCountry: 'SE',
			ingredients: 'Spring water, carbon dioxide',
			allergens: [],
			description: 'Swedish spring water with fine bubbles and a clean taste.',
			storage: 'Cool and dark, up to 12 months'
		},
		{
			slug: 'elderflower',
			name: 'Elderflower drink',
			category: 'beverages',
			type: 'Soft drinks',
			quantity: [750, 'ml'],
			priceOre: 3490,
			originCountry: 'SE',
			isOutOfStock: true,
			ingredients: 'Water, sugar, elderflower extract, lemon juice, carbon dioxide',
			allergens: [],
			description: 'Lightly sparkling, with the taste of Swedish elderflower and a little lemon.',
			storage: 'In the fridge, use within 3 days of opening'
		},
		{
			slug: 'peas',
			name: 'Garden peas',
			category: 'frozen',
			type: 'Vegetables',
			quantity: [600, 'g'],
			priceOre: 2790,
			originCountry: 'SE',
			allergens: [],
			description: 'Small, sweet peas, frozen within three hours of picking.',
			storage: 'In the freezer, up to 12 months'
		}
	]
};

const akesLivs: SampleCatalogue = {
	categories: [
		{
			slug: 'gront',
			picture: 'carrots',
			name: 'Grönt',
			intro: 'Frukt och grönsaker från gårdar i Uppland.'
		},
		{
			slug: 'mejeri',
			picture: 'milk',
			name: 'Mejeri och bröd',
			intro: 'Ost, fil och bröd från nära håll.'
		},
		{ slug: 'hushall', name: 'Hushåll', intro: 'Sådant som behövs i köket.' }
	],
	products: [
		{
			slug: 'applen',
			picture: 'apples',
			name: 'Äpplen Aroma',
			category: 'gront',
			type: 'Frukt',
			quantity: [1000, 'g'],
			priceOre: 3500,
			wasOre: 4200,
			originCountry: 'SE',
			isOrganic: true,
			isFeatured: true,
			allergens: [],
			description: 'Syrliga och saftiga äpplen från en gård utanför Uppsala.',
			storage: 'I kylen, upp till 3 veckor'
		},
		{
			slug: 'rodbetor',
			name: 'Rödbetor',
			category: 'gront',
			type: 'Rotfrukter',
			quantity: [750, 'g'],
			priceOre: 2400,
			originCountry: 'SE',
			allergens: [],
			description: 'Söta rödbetor, goda att rosta i ugnen.',
			storage: 'Mörkt och svalt, upp till 2 veckor'
		},
		{
			slug: 'sparris',
			name: 'Grön sparris',
			category: 'gront',
			type: 'Grönsaker',
			quantity: [500, 'g'],
			priceOre: 5900,
			originCountry: 'SE',
			isOutOfStock: true,
			allergens: [],
			description: 'Säsongens sparris, skördad för hand.',
			storage: 'I kylen, upp till 3 dagar'
		},
		{
			slug: 'hardost',
			name: 'Lagrad hårdost',
			category: 'mejeri',
			type: 'Ost',
			quantity: [450, 'g'],
			priceOre: 8900,
			originCountry: 'SE',
			isFeatured: true,
			ingredients: 'Pastöriserad MJÖLK, salt, syrningskultur, löpe',
			allergens: ['milk'],
			description: 'Smakrik ost som lagrats i tolv månader.',
			storage: 'I kylen, upp till 4 veckor'
		},
		{
			slug: 'ragbrod',
			picture: 'bread',
			name: 'Rågbröd',
			category: 'mejeri',
			type: 'Bröd',
			quantity: [600, 'g'],
			priceOre: 4500,
			originCountry: 'SE',
			ingredients: 'RÅGMJÖL, VETEMJÖL, vatten, surdeg, salt, sirap',
			allergens: ['gluten'],
			description: 'Mustigt bröd bakat på surdeg.',
			storage: 'I rumstemperatur, upp till 4 dagar'
		},
		{
			slug: 'servetter',
			popularity: 25,
			name: 'Servetter, 50-pack',
			category: 'hushall',
			type: 'Pappersvaror',
			quantity: [50, 'piece'],
			priceOre: 2900,
			vatClass: 'standard',
			description: 'Mjuka servetter i återvunnet papper.',
			storage: 'Torrt'
		},
		{
			slug: 'glogg',
			popularity: 14,
			name: 'Alkoholfri glögg',
			category: 'mejeri',
			type: 'Dryck',
			quantity: [750, 'ml'],
			priceOre: 5500,
			status: 'draft',
			description: 'Kryddig glögg utan alkohol. Innehållet är inte ifyllt ännu.',
			storage: 'Svalt'
		},
		{
			slug: 'julmust',
			popularity: 6,
			name: 'Julmust',
			category: 'mejeri',
			type: 'Dryck',
			quantity: [1500, 'ml'],
			priceOre: 2200,
			status: 'archived',
			ingredients: 'Kolsyrat vatten, socker, humle- och KORNMALTEXTRAKT',
			allergens: ['gluten'],
			description: 'Säljs inte längre.',
			storage: 'Svalt'
		}
	]
};

/** By store slug. */
export const sampleCatalogues: Record<string, SampleCatalogue> = {
	freshmart,
	'akes-livs': akesLivs
};
