// What every template receives. A new design gets the same data, so it needs no server work.
import type { Component, Snippet } from 'svelte';
import type { AddressInput, Problems } from '#lib/domain/account.ts';
import type { AllergenCode } from '#lib/domain/allergens.ts';
import type { ContentSlug } from '#lib/domain/content-pages.ts';
import type { NetUnit } from '#lib/domain/prices.ts';
import type { ListOptions, ListQuery } from '#lib/domain/product-list.ts';
import type { OrderChange, OrderStatus, OrderFilter } from '#lib/domain/order.ts';
import type { VatLine } from '#lib/domain/vat.ts';

export type Shop = {
	name: string;
	/** The language of the store's own texts. */
	defaultLocale: 'sv' | 'en';
	tagline: string | null;
	/** The address of the store's logo, or null for the standard mark. */
	logo: string | null;
	brandColor: string | null;
	accentColor: string | null;
	legalName: string | null;
	orgNumber: string | null;
	contactEmail: string | null;
	contactPhone: string | null;
	contactAddress: string | null;
	facebookUrl: string | null;
	instagramUrl: string | null;
	xUrl: string | null;
	openingHours: string | null;
	deliveryText: string | null;
	/** In öre. Empty: delivery is never free. */
	freeDeliveryFromOre: number | null;
	deliveryFeeOre: number | null;
	categories: { slug: string; name: string }[];
	year: number;
	/** The content pages this store has, in the page's language or the store's. */
	pages: ContentSlug[];
};

export type CartLine = {
	productId: string;
	/** The store's own text. */
	name: string;
	/** Null when the product has no page any more. */
	slug: string | null;
	image: string | null;
	netQuantity: number | null;
	netUnit: NetUnit | null;
	quantity: number;
	/** Both null when the product cannot be bought: the line is not counted. */
	unitPriceOre: number | null;
	lineTotalOre: number | null;
};

export type CartView = {
	/** When it was read: an older one never replaces a newer one. */
	readAt: number;
	lines: CartLine[];
	count: number;
	subtotalOre: number;
	discountOre: number;
	deliveryOre: number;
	totalOre: number;
	/** Null: delivery is never free. */
	untilFreeDeliveryOre: number | null;
	freeDeliveryFromOre: number | null;
	/** A line must be removed before the checkout. */
	blocked: boolean;
	promo: CartPromo | null;
};

export type CartChange = 'add' | 'less' | 'remove' | 'clear' | 'code' | 'uncode';

/** Why a promo code gives no discount. */
export type PromoProblem = 'unknown' | 'expired' | 'sign-in' | 'not-first';

export type CartPromo = {
	code: string;
	percent: number;
	firstOrderOnly: boolean;
	/** With a problem it gives no discount. */
	problem: PromoProblem | null;
};

/** What became of adding or removing a code without JavaScript. */
export type CodeNote = { outcome: CartOutcome; typed: string };

/** A first-order code that works now. */
export type Offer = { code: string; percent: number };

export type CartOutcome =
	| 'added'
	| 'changed'
	| 'removed'
	| 'cleared'
	| 'at-max'
	| 'full'
	| 'unavailable'
	| 'gone'
	| 'too-many'
	| 'code-added'
	| 'code-removed'
	| 'code-empty'
	| `code-${PromoProblem}`
	| 'code-too-many'
	| 'no-cart';

/** What became of "Order again". */
export type Again = {
	/** How many items were added. */
	added: number;
	missing: string[];
	/** A limit of the cart left out some. */
	limited: boolean;
};

export type CancelResult = {
	number: string;
	/** `too-late`: the store has packed it. `no-answer`: it may not have been cancelled. */
	outcome: 'cancelled' | 'already' | 'too-late' | 'no-answer';
};

export type OrderListView = {
	/** The account has orders at all. */
	any: boolean;
	search: string;
	filter: OrderFilter;
	page: number;
	pages: number;
	/** The order whose cancel the address asks about. */
	asked: string | null;
	orders: {
		number: string;
		placedAt: Date;
		status: OrderStatus;
		totalOre: number;
		products: { productId: string; name: string; quantity: number; image: string | null }[];
		/** Products beyond the pictures. */
		more: number;
	}[];
};

/** What a change of the cart answers. */
export type CartAnswer = {
	again?: Again | null;
	outcome?: CartOutcome;
	name?: string | null;
	quantity?: number;
	cart: CartView;
};

/** Who is signed in. The name is null until the profile has one. */
export type Account = {
	email: string;
	name: string | null;
	/** Of the default address, which is delivered to. */
	street: string | null;
	/** Staff and owners get a link to the store admin. */
	admin: boolean;
};

export type Profile = {
	email: string;
	firstName: string | null;
	lastName: string | null;
	/** `+46…`. */
	phone: string | null;
	/** Staff and owners cannot delete themselves. */
	canDelete: boolean;
};

/** What a form of the profile sends back after it was not accepted. */
export type ProfileForm = {
	section: 'details' | 'password' | 'delete';
	problems?: Problems;
	problem?: 'too-many' | 'staff';
	/** With `too-many`: how long to wait. */
	minutes?: number;
	values?: { firstName: string; lastName: string; phone: string };
};

export type Address = {
	id: string;
	label: string;
	street: string;
	details: string | null;
	/** Five digits. */
	postcode: string;
	city: string;
	isDefault: boolean;
};

/** Without JavaScript, adding, editing and deleting are pages of their own. */
export type AddressesView =
	{ name: 'list' | 'new' } | { name: 'edit' | 'delete'; address: Address };

export type AddressesForm = {
	problems?: Problems;
	problem?: 'full';
	values?: AddressInput & { id: string };
};

/** What a sign-in form sends back after it was not accepted. */
export type AccountForm = {
	email?: string;
	remember?: boolean;
	terms?: boolean;
	problems?: Problems;
	problem?: 'wrong' | 'unconfirmed' | 'too-many' | 'bad-link';
	/** With `too-many`: how long to wait. */
	minutes?: number;
	/** The email was sent once more. */
	resent?: boolean;
};

export type VerifyEmailView =
	| { view: 'password'; token: string }
	| { view: 'sent'; email: string }
	| { view: 'bad-link' | 'new-link' };

export type ResetPasswordView = { view: 'password'; token: string } | { view: 'bad-link' | 'done' };

export type InviteView =
	| {
			view: 'accept';
			token: string;
			role: 'staff' | 'owner';
			firstName: string;
			lastName: string;
	  }
	| { view: 'bad-link' | 'done' };

/** A product as a list shows it. */
export type ProductSummary = {
	id: string;
	slug: string;
	name: string;
	/** The picture's address, or null for the placeholder. */
	image: string | null;
	netQuantity: number;
	netUnit: NetUnit;
	originCountry: string | null;
	isOrganic: boolean;
	isAvailable: boolean;
	priceOre: number;
	comparisonPrice: { amountOre: number; per: 'kg' | 'l' | 'piece' };
	/** The lowest price of the 30 days before the offer, and the saving from it. */
	offer: { beforeOre: number; savingPercent: number | null } | null;
};

/** A product on its own page. */
export type ProductDetails = ProductSummary & {
	category: { slug: string; name: string };
	description: string | null;
	storage: string | null;
	ingredients: string | null;
	/** In the order of the regulation. Null: nothing is stated. Empty: no listed allergens. */
	allergens: AllergenCode[] | null;
};

/** What the search field suggests while someone types. */
export type Suggestions = {
	/** Null for a collection, whose name comes from the message files. */
	categories: { slug: string; name: string | null }[];
	products: Pick<
		ProductSummary,
		'slug' | 'name' | 'image' | 'netQuantity' | 'netUnit' | 'isAvailable' | 'priceOre'
	>[];
};

/** A tile on the start page: a category or a collection. */
export type CategoryTile = {
	slug: string;
	/** Null for a collection, whose name comes from the message files. */
	name: string | null;
	image: string | null;
};

export type HomeContent = {
	tiles: CategoryTile[];
	featured: ProductSummary[];
	deals: ProductSummary[];
	/** Null for someone signed in, and when there is no such code. */
	offer: Offer | null;
	/** From the last delivered order; null without one, or with nothing to buy from it. */
	again: {
		number: string;
		placedAt: Date;
		productIds: string[];
		products: ProductSummary[];
	} | null;
};

export type ProductList = {
	/** The page's address without filters: `/c/fruit`. */
	path: string;
	/** `organic`, `deals`, `search` or a category's slug. */
	slug: string;
	/** Null for a collection and a search. */
	category: { name: string; intro: string | null } | null;
	query: ListQuery;
	options: ListOptions;
	/** How many products pass the filters. */
	total: number;
	/** How many products there are without filters. */
	all: number;
	/** The first `query.show` of them. */
	products: ProductSummary[];
};

export type CheckoutValues = {
	name: string;
	email: string;
	phone: string;
	street: string;
	details: string;
	postcode: string;
	city: string;
	note: string;
	/** The address is to be saved to the account, under `label`. */
	save: boolean;
	label: string;
	/** The id of the chosen saved address. */
	saved: string;
};

export type CheckoutPage = {
	/** One order is made for each. */
	key: string;
	current: CartView;
	initial: CheckoutValues;
	addresses: Address[];
	signedIn: boolean;
	/** A text is sent with the confirmation. */
	texts: boolean;
	/** Null: no postcode to ask about. */
	delivers: boolean | null;
};

/** What the checkout sends back when the order was not placed, with everything typed. */
export type CheckoutForm = {
	key: string;
	values: CheckoutValues;
	cart: CartView;
	/** How the cart differs from what was on the page. */
	changes: OrderChange[];
	delivers: boolean | null;
	refusal?:
		| { reason: 'invalid'; problems: Problems & { key?: 'invalid' } }
		| { reason: 'too-many'; retryAt: Date }
		| { reason: 'empty' | 'area' | 'unavailable' | 'changed' };
};

/** An order, from its own copies. */
export type Order = {
	number: string;
	placedAt: Date;
	status: OrderStatus;
	paymentStatus: string;
	paymentMethod: 'cash' | 'card' | null;
	/** What was paid; null until then. */
	collectedOre: number | null;
	name: string;
	phone: string | null;
	street: string;
	details: string | null;
	postcode: string;
	city: string;
	note: string | null;
	deliveryText: string | null;
	promoCode: string | null;
	subtotalOre: number;
	discountOre: number;
	deliveryOre: number;
	totalOre: number;
	vatLines: VatLine[];
	items: {
		name: string;
		sizeText: string;
		unitPriceOre: number;
		/** Less than ordered when staff took some out. */
		quantity: number;
		quantityOrdered: number;
		lineTotalOre: number;
	}[];
};

export type Template = {
	Checkout: Component<{ shop: Shop; page: CheckoutPage; form: CheckoutForm | null }>;
	/** An order, on its private link or in the account. `placed`: it was placed just now. */
	Order: Component<{
		shop: Shop;
		order: Order;
		placed: boolean;
		account?: boolean;
		asked?: boolean;
		cancelled?: CancelResult | null;
		receiptHref: string;
	}>;
	Orders: Component<{ shop: Shop; view: OrderListView; cancelled: CancelResult | null }>;
	/** The start page. */
	Home: Component<{ shop: Shop; content: HomeContent; accountDeleted: boolean }>;
	/** The signed-in customer's details, password and account. */
	Profile: Component<{
		shop: Shop;
		profile: Profile;
		form: ProfileForm | null;
		done: 'details' | 'password' | null;
	}>;
	Addresses: Component<{
		shop: Shop;
		addresses: Address[];
		view: AddressesView;
		form: AddressesForm | null;
		done: 'saved' | 'default' | 'deleted' | null;
	}>;
	/** A category or a collection, with its filters. */
	ProductList: Component<{ shop: Shop; list: ProductList }>;
	/** One product, with what a customer needs to know before buying. */
	Product: Component<{ shop: Shop; product: ProductDetails; related: ProductSummary[] }>;
	/** Header, menu and footer around a page. */
	Layout: Component<{
		shop: Shop;
		account: Account | null;
		/** Why a change sent without JavaScript was not made. */
		cartNote: CartOutcome | null;
		children: Snippet;
	}>;
	/** The cart's own page. `confirmClear`: it asks before the cart is cleared. */
	Cart: Component<{
		shop: Shop;
		confirmClear: boolean;
		codeNote: CodeNote | null;
		again: Again | null;
	}>;
	SignIn: Component<{ shop: Shop; form: AccountForm | null; next: string }>;
	Register: Component<{ shop: Shop; form: AccountForm | null; offer: Offer | null }>;
	/** Check your email, enter the password, or ask for a new link. */
	VerifyEmail: Component<{ shop: Shop; form: AccountForm | null; page: VerifyEmailView }>;
	/** A page with the store's own text: terms, privacy and so on. */
	ContentPage: Component<{
		shop: Shop;
		slug: ContentSlug;
		/** Safe HTML from the store's text, if it has one. */
		html: string | null;
		/** The language of the text. */
		textLocale: 'sv' | 'en';
	}>;
	/** The store's own 404 page. */
	NotFound: Component<{ shop: Shop }>;
	/** Ask for a reset link; `sentTo` is set right after one was asked for. */
	ForgotPassword: Component<{ shop: Shop; form: AccountForm | null; sentTo: string | null }>;
	/** Choose a new password with a reset link. */
	ResetPassword: Component<{ shop: Shop; form: AccountForm | null; page: ResetPasswordView }>;
	/** Accept an invite to work in the store. */
	Invite: Component<{ shop: Shop; form: AccountForm | null; page: InviteView }>;
};
