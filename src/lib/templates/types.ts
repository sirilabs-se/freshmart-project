// What every template receives. A new design gets the same data, so it needs no server work.
import type { Component, Snippet } from 'svelte';

export type Shop = {
	name: string;
	/** The language of the store's own texts. */
	defaultLocale: 'sv' | 'en';
	tagline: string | null;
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
	categories: { slug: string; name: string }[];
	year: number;
};

export type Template = {
	/** Header, menu and footer around a page. */
	Layout: Component<{ shop: Shop; children: Snippet }>;
	/** The store's own 404 page. */
	NotFound: Component<{ shop: Shop }>;
};
