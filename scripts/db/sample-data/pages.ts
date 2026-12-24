// Sample texts for the sample stores' own pages, in Markdown. They are not legal advice and name
// no platform and no other store. FreshMart has both languages; Åkes Livs only Swedish, and no
// text for the contact page.
import type { ContentSlug } from '../../../src/lib/domain/content-pages.ts';

export type SamplePage = { slug: ContentSlug; locale: 'sv' | 'en'; body: string };

const sampleEn = '*This is a sample text. Replace it with your own.*';
const sampleSv = '*Det här är en exempeltext. Byt ut den mot din egen.*';

const pages = (locale: 'sv' | 'en', bodies: Partial<Record<ContentSlug, string>>): SamplePage[] =>
	Object.entries(bodies).map(([slug, body]) => ({
		slug: slug as ContentSlug,
		locale,
		body: `${locale === 'sv' ? sampleSv : sampleEn}\n\n${body}`
	}));

export const samplePages: Record<string, SamplePage[]> = {
	freshmart: [
		...pages('en', {
			terms: `## Orders

An order is binding when we have confirmed it. Prices are in Swedish kronor and include VAT.

## Payment

You pay on delivery, by card or cash.

## Returns

See [Returns](/returns).`,
			privacy: `## What we store

Your name, address and contact details, to deliver your orders.

## Cookies

The shop uses only necessary cookies.

## Your rights

You can ask to see, correct or delete your data.`,
			delivery: `We deliver every day between 07:00 and 22:00.

| Order | Delivery fee |
| --- | --- |
| Under 500 SEK | 49 SEK |
| 500 SEK or more | Free |

You pay on delivery.`,
			returns: `## Food

Perishable food cannot be returned.

## Other goods

Other goods usually have a 14-day right of withdrawal. Contact us before you send anything back.

## Something wrong?

Tell us as soon as you can if something is damaged or missing.`,
			contact: 'We answer every day. Have your order number ready.'
		}),
		...pages('sv', {
			terms: `## Beställningar

En beställning är bindande när vi har bekräftat den. Priserna är i svenska kronor inklusive moms.

## Betalning

Du betalar vid leverans, med kort eller kontant.

## Returer

Se [Returer](/returns).`,
			privacy: `## Vad vi sparar

Namn, adress och kontaktuppgifter, för att kunna leverera dina beställningar.

## Kakor

Butiken använder bara nödvändiga kakor.

## Dina rättigheter

Du kan be att få se, rätta eller radera dina uppgifter.`,
			delivery: `Vi levererar alla dagar mellan 07 och 22.

| Beställning | Leveransavgift |
| --- | --- |
| Under 500 kr | 49 kr |
| 500 kr eller mer | Fri |

Du betalar vid leverans.`,
			returns: `## Livsmedel

Färskvaror kan inte returneras.

## Övriga varor

Övriga varor har oftast 14 dagars ångerrätt. Hör av dig innan du skickar tillbaka något.

## Något som är fel?

Säg till så snart du kan om något är skadat eller saknas.`,
			contact: 'Vi svarar alla dagar. Ha gärna ordernumret till hands.'
		})
	],
	'akes-livs': pages('sv', {
		terms: `## Beställningar

En beställning är bindande när vi har bekräftat den. Priserna är i svenska kronor inklusive moms.

## Betalning

Du betalar vid leverans, med kort eller kontant.`,
		privacy: `## Vad vi sparar

Namn, adress och kontaktuppgifter, för att kunna leverera dina beställningar.

## Kakor

Butiken använder bara nödvändiga kakor.`,
		delivery: `Vi kör ut tisdag till lördag mellan 16 och 20. Leveransen kostar 39 kr.

Du betalar vid leverans.`,
		returns: `## Livsmedel

Färskvaror kan inte returneras.

## Övriga varor

Övriga varor har oftast 14 dagars ångerrätt.`
	})
};
