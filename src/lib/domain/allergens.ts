// The 14 allergens of EU regulation 1169/2011, Annex II, stored as short codes.
export const allergenCodes = [
	'gluten',
	'crustaceans',
	'eggs',
	'fish',
	'peanuts',
	'soy',
	'milk',
	'nuts',
	'celery',
	'mustard',
	'sesame',
	'sulphites',
	'lupin',
	'molluscs'
] as const;

export type AllergenCode = (typeof allergenCodes)[number];
