// The two sample stores for development. Nothing here belongs to a real person or company:
// emails and links end in .example, phone numbers are from the range PTS keeps for fiction
// (08-465 004 00 to 08-465 004 99), and the organisation number is plainly made up.
// Amounts are in öre.

/**
 * A confirmed customer of each sample store: the same email, another password in each. They are
 * for this machine only, and README.md shows them.
 */
export const sampleCustomerEmail = 'customer@example.com';

/** Each store has an owner and a staff member, with these addresses. */
const staffOf = (owner: string, staff: string) => [
	{
		email: 'owner@example.com',
		firstName: 'Sara',
		lastName: 'Lindqvist',
		role: 'owner',
		password: owner
	},
	{ email: 'staff@example.com', firstName: 'Johan', lastName: 'Ek', role: 'staff', password: staff }
];

export type SampleStore = {
	staff: ReturnType<typeof staffOf>;
	/** The password of the store's sample customer. */
	customerPassword: string;
	customer: {
		firstName: string;
		lastName: string;
		/** From the range PTS keeps for fiction: 070-174 06 05 to 06 99. */
		phone: string;
		/** Inside the delivery area. The first is the default. */
		addresses: {
			label: string;
			street: string;
			details: string | null;
			postcode: string;
			city: string;
		}[];
	};
	/** An expired code ended a day before the data was added. */
	promoCodes: { code: string; percent: number; firstOrderOnly: boolean; expired: boolean }[];
	slug: string;
	name: string;
	settings: {
		tagline: string;
		defaultLocale: 'sv' | 'en';
		brandColor: string | null;
		accentColor: string | null;
		orderPrefix: string;
		legalName: string;
		orgNumber: string | null;
		contactEmail: string;
		contactPhone: string;
		contactAddress: string;
		facebookUrl: string | null;
		instagramUrl: string | null;
		xUrl: string | null;
	};
	branch: {
		name: string;
		deliveryFeeOre: number;
		freeDeliveryFromOre: number | null;
		deliveryText: string;
		openingHours: string;
	};
	postcodePrefixes: string[];
};

export const sampleStores: SampleStore[] = [
	{
		slug: 'freshmart',
		promoCodes: [
			{ code: 'FIRSTTIME20', percent: 20, firstOrderOnly: true, expired: false },
			{ code: 'SAVE10', percent: 10, firstOrderOnly: false, expired: false },
			{ code: 'SUMMER15', percent: 15, firstOrderOnly: false, expired: true }
		],
		customerPassword: 'FreshMart-1!',
		staff: staffOf('FreshOwner-1!', 'FreshStaff-1!'),
		customer: {
			firstName: 'Anna',
			lastName: 'Exempel',
			phone: '+46701740605',
			addresses: [
				{
					label: 'Home',
					street: 'Exempelgatan 12',
					details: 'Door code 0000',
					postcode: '11122',
					city: 'Stockholm'
				},
				{
					label: 'Work',
					street: 'Exempeltorget 3',
					details: null,
					postcode: '12030',
					city: 'Stockholm'
				}
			]
		},
		name: 'FreshMart',
		settings: {
			tagline: 'Fresh • Organic • Local',
			defaultLocale: 'en',
			// Empty: the template's own colours.
			brandColor: null,
			accentColor: null,
			orderPrefix: 'FM',
			legalName: 'FreshMart Sample AB',
			orgNumber: '000000-0000',
			contactEmail: 'hello@freshmart.example',
			contactPhone: '+46846500400',
			contactAddress: 'Exempelgatan 1, 111 22 Stockholm',
			facebookUrl: 'https://facebook.example/freshmart',
			instagramUrl: 'https://instagram.example/freshmart',
			xUrl: 'https://x.example/freshmart'
		},
		branch: {
			name: 'FreshMart Stockholm',
			deliveryFeeOre: 4900,
			// docs/design/assets/store.js: FREE_DELIVERY_FROM = 500 SEK.
			freeDeliveryFromOre: 50000,
			deliveryText: 'We deliver every day between 07:00 and 22:00.',
			openingHours: 'Every day 07:00–22:00'
		},
		postcodePrefixes: ['11', '12']
	},
	{
		slug: 'akes-livs',
		promoCodes: [{ code: 'VÄLKOMMEN10', percent: 10, firstOrderOnly: false, expired: false }],
		customerPassword: 'AkesLivs-2?',
		staff: staffOf('AkesOwner-2?', 'AkesStaff-2?'),
		customer: {
			firstName: 'Erik',
			lastName: 'Exempel',
			phone: '+46701740606',
			addresses: [
				{
					label: 'Hemma',
					street: 'Exempelvägen 8',
					details: null,
					postcode: '75320',
					city: 'Uppsala'
				},
				{
					label: 'Stugan',
					street: 'Exempelstigen 4',
					details: 'Gul grind',
					postcode: '75591',
					city: 'Uppsala'
				}
			]
		},
		name: 'Åkes Livs',
		settings: {
			tagline: 'Mat från gårdar nära dig',
			defaultLocale: 'sv',
			brandColor: '#7a2e1f',
			accentColor: '#8ecae6',
			orderPrefix: 'AL',
			legalName: 'Åkes Livs Exempel HB',
			// Empty on purpose, so later pages are tested without them.
			orgNumber: null,
			contactEmail: 'kontakt@akes-livs.example',
			contactPhone: '+46846500401',
			contactAddress: 'Exempelvägen 2, 753 20 Uppsala',
			facebookUrl: null,
			instagramUrl: null,
			xUrl: null
		},
		branch: {
			name: 'Åkes Livs Uppsala',
			deliveryFeeOre: 3900,
			// Empty: delivery is never free.
			freeDeliveryFromOre: null,
			deliveryText: 'Vi kör ut tisdag till lördag mellan 16 och 20.',
			openingHours: 'Måndag–fredag 8–20, lördag–söndag 9–18'
		},
		postcodePrefixes: ['753', '754', '75591']
	}
];
