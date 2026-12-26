// Every message there is: its name, what it is made from, and how it is written. The finished text
// is never stored, only the payload.
import { z } from 'zod';
import { formatPostcode } from '#lib/domain/account.ts';
import { storeShades, templateShades } from '#lib/domain/brand-colours.ts';
import { formatAmount, formatDifference } from '#lib/domain/format-amount.ts';
import { formatDate } from '#lib/domain/format-date.ts';
import { fitSms } from '#lib/domain/sms.ts';
import { m } from '#lib/paraglide/messages.js';

/** What a message shows about its store. */
export type MessageStore = {
	name: string;
	/** Where replies go, if the store has an address. */
	contactEmail: string | null;
	brandColor: string | null;
	accentColor: string | null;
};

export type Rendered = { subject: string; text: string; html: string };

type Content = {
	subject: string;
	paragraphs: string[];
	/** Left out where there is nothing to open. */
	link?: { label: string; url: string };
	/** Parts with a heading, after the rest: one line per entry. */
	sections?: { heading: string; lines: string[] }[];
};

const webLink = z.url({ protocol: /^https?$/ });

function template<S extends z.ZodType>(
	payload: S,
	write: (payload: z.output<S>, store: string, locale: 'sv' | 'en') => Content
) {
	return { payload, write };
}

const ore = z.int().nonnegative();
const line = z.string().nullable();

const orderPlaced = z.strictObject({
	link: webLink,
	returnsLink: webLink.nullable(),
	number: z.string(),
	items: z.array(
		z.strictObject({ name: z.string(), sizeText: z.string(), quantity: ore, totalOre: ore })
	),
	subtotalOre: ore,
	discountOre: ore,
	promoCode: line,
	deliveryOre: ore,
	totalOre: ore,
	vatLines: z.array(z.strictObject({ percent: ore, amountOre: ore, vatOre: ore })),
	name: z.string(),
	street: z.string(),
	details: line,
	postcode: z.string(),
	city: z.string(),
	deliveryText: line,
	seller: z.strictObject({
		legalName: line,
		orgNumber: line,
		email: line,
		phone: line,
		address: line
	})
});

const orderReceipt = z.strictObject({
	number: z.string(),
	deliveredAt: z.iso.datetime(),
	items: z.array(
		z.strictObject({
			name: z.string(),
			sizeText: z.string(),
			quantity: ore,
			unitPriceOre: ore,
			totalOre: ore
		})
	),
	subtotalOre: ore,
	discountOre: ore,
	promoCode: line,
	deliveryOre: ore,
	totalOre: ore,
	vatLines: z.array(z.strictObject({ percent: ore, amountOre: ore, vatOre: ore })),
	method: z.enum(['card', 'cash']),
	paidOre: ore,
	roundingOre: z.int(),
	seller: z.strictObject({
		legalName: z.string(),
		orgNumber: line,
		address: line,
		email: line,
		phone: line
	})
});

/** Only the parts that are filled in, each on a line of its own. */
const lines = (...parts: (string | null)[]) =>
	parts.flatMap((part) => (part ? part.split('\n') : []));

function writeOrder(order: z.output<typeof orderPlaced>, store: string, locale: 'sv' | 'en') {
	const amount = (value: number) => formatAmount(value, locale);
	const { number, seller } = order;
	const sums = lines(
		m.email_order_subtotal({ amount: amount(order.subtotalOre) }, { locale }),
		order.discountOre
			? m.email_order_discount(
					{ code: order.promoCode ?? '', amount: amount(order.discountOre) },
					{ locale }
				)
			: null,
		m.email_order_delivery({ amount: amount(order.deliveryOre) }, { locale }),
		m.email_order_total({ amount: amount(order.totalOre) }, { locale }),
		...order.vatLines.map(
			({ percent, vatOre }) => `${m.order_vat_line({ percent }, { locale })}: ${amount(vatOre)}`
		)
	);
	const org = seller.orgNumber ? m.email_order_org({ number: seller.orgNumber }, { locale }) : null;
	return {
		subject: m.email_order_subject({ store, number }, { locale }),
		paragraphs: [
			m.email_order_text({ number }, { locale }),
			m.email_order_link_days({}, { locale })
		],
		link: { label: m.email_order_link({}, { locale }), url: order.link },
		sections: [
			{
				heading: m.order_products({}, { locale }),
				lines: order.items.map(
					({ name, sizeText, quantity, totalOre }) =>
						`${quantity} × ${oneLine(name)}, ${sizeText}: ${amount(totalOre)}`
				)
			},
			{ heading: m.cart_total({}, { locale }), lines: sums },
			{
				heading: m.checkout_address({}, { locale }),
				lines: lines(
					order.name,
					order.street,
					order.details,
					`${formatPostcode(order.postcode)} ${order.city}`
				)
			},
			{
				heading: m.checkout_delivery({}, { locale }),
				lines: lines(order.deliveryText)
			},
			{
				heading: m.checkout_payment({}, { locale }),
				lines: [m.email_order_pay({ amount: amount(order.totalOre) }, { locale })]
			},
			{
				heading: m.email_order_seller({}, { locale }),
				lines: lines(
					seller.legalName,
					org,
					seller.address,
					seller.email,
					seller.phone,
					m.email_order_cancel({}, { locale }),
					order.returnsLink ? m.email_order_returns({ link: order.returnsLink }, { locale }) : null
				)
			}
		].filter((section) => section.lines.length)
	};
}

function writeReceipt(
	receipt: z.output<typeof orderReceipt>,
	store: string,
	locale: 'sv' | 'en'
): Content {
	const amount = (value: number) => formatAmount(value, locale);
	const { number, seller, method } = receipt;
	const date = formatDate(new Date(receipt.deliveredAt), locale);
	return {
		subject: m.email_receipt_subject({ store, number }, { locale }),
		paragraphs: [m.email_receipt_text({ number, date }, { locale })],
		sections: [
			{
				heading: m.order_products({}, { locale }),
				lines: receipt.items.map(
					({ name, sizeText, quantity, unitPriceOre, totalOre }) =>
						`${quantity} × ${oneLine(name)}, ${sizeText}, ${m.receipt_each({ amount: amount(unitPriceOre) }, { locale })}: ${amount(totalOre)}`
				)
			},
			{
				heading: m.cart_total({}, { locale }),
				lines: lines(
					m.email_order_subtotal({ amount: amount(receipt.subtotalOre) }, { locale }),
					receipt.discountOre
						? m.email_order_discount(
								{ code: receipt.promoCode ?? '', amount: amount(receipt.discountOre) },
								{ locale }
							)
						: null,
					m.email_order_delivery({ amount: amount(receipt.deliveryOre) }, { locale }),
					m.email_order_total({ amount: amount(receipt.totalOre) }, { locale }),
					...receipt.vatLines.map((vat) =>
						m.receipt_vat_line(
							{ percent: vat.percent, vat: amount(vat.vatOre), base: amount(vat.amountOre) },
							{ locale }
						)
					)
				)
			},
			{
				heading: m.checkout_payment({}, { locale }),
				lines: lines(
					method === 'cash'
						? m.receipt_rounding(
								{ amount: formatDifference(receipt.roundingOre, locale) },
								{ locale }
							)
						: null,
					m[`order_paid_${method}`]({ amount: amount(receipt.paidOre) }, { locale })
				)
			},
			{
				heading: m.email_order_seller({}, { locale }),
				lines: lines(
					seller.legalName,
					seller.orgNumber ? m.email_order_org({ number: seller.orgNumber }, { locale }) : null,
					seller.address,
					seller.email,
					seller.phone
				)
			}
		]
	};
}

export const templates = {
	'order-receipt': template(orderReceipt, writeReceipt),
	'order-placed': template(orderPlaced, writeOrder),
	// No link: the token of the order's link is not stored.
	'order-cancelled': template(
		z.strictObject({ number: z.string(), totalOre: ore }),
		({ number, totalOre }, store, locale) => ({
			subject: m.email_cancelled_subject({ store, number }, { locale }),
			paragraphs: [
				m.email_cancelled_text({ number }, { locale }),
				m.email_cancelled_total({ amount: formatAmount(totalOre, locale) }, { locale })
			]
		})
	),
	'order-changed': template(
		z.strictObject({
			number: z.string(),
			totalOre: ore,
			changes: z.array(z.strictObject({ name: z.string(), from: ore, to: ore })).min(1)
		}),
		({ number, totalOre, changes }, store, locale) => ({
			subject: m.email_changed_subject({ store, number }, { locale }),
			paragraphs: [
				m.email_changed_text({ number }, { locale }),
				m.email_changed_total({ amount: formatAmount(totalOre, locale) }, { locale })
			],
			sections: [
				{
					heading: m.email_changed_heading({}, { locale }),
					lines: changes.map(({ name, from, to }) =>
						to
							? m.email_changed_lowered({ name: oneLine(name), from, to }, { locale })
							: m.email_changed_missing({ name: oneLine(name) }, { locale })
					)
				}
			]
		})
	),
	'unused-account': template(z.strictObject({ link: webLink }), ({ link }, store, locale) => ({
		subject: m.email_unused_subject({ store }, { locale }),
		paragraphs: [m.email_unused_text({ store }, { locale }), m.email_unused_keep({}, { locale })],
		link: { label: m.sign_in({}, { locale }), url: link }
	})),
	'confirm-address': template(z.strictObject({ link: webLink }), ({ link }, store, locale) => ({
		subject: m.email_confirm_subject({ store }, { locale }),
		paragraphs: [
			m.email_confirm_text({ store }, { locale }),
			m.email_confirm_ignore({}, { locale })
		],
		link: { label: m.email_confirm_link({}, { locale }), url: link }
	})),
	'already-registered': template(z.strictObject({ link: webLink }), ({ link }, store, locale) => ({
		subject: m.email_registered_subject({ store }, { locale }),
		paragraphs: [
			m.email_registered_text({ store }, { locale }),
			m.email_registered_ignore({}, { locale })
		],
		link: { label: m.sign_in({}, { locale }), url: link }
	})),
	'staff-invite': template(
		z.strictObject({ link: webLink, role: z.enum(['staff', 'owner']) }),
		({ link, role }, store, locale) => ({
			subject: m.email_invite_subject({ store }, { locale }),
			paragraphs: [
				role === 'owner'
					? m.email_invite_owner({ store }, { locale })
					: m.email_invite_staff({ store }, { locale }),
				m.email_invite_days({}, { locale }),
				m.email_invite_ignore({}, { locale })
			],
			link: { label: m.email_invite_link({}, { locale }), url: link }
		})
	),
	'reset-password': template(z.strictObject({ link: webLink }), ({ link }, store, locale) => ({
		subject: m.email_reset_subject({ store }, { locale }),
		paragraphs: [
			m.email_reset_text({ store }, { locale }),
			m.link_one_hour({}, { locale }),
			m.email_reset_ignore({}, { locale })
		],
		link: { label: m.reset_password({}, { locale }), url: link }
	}))
};

export type TemplateName = keyof typeof templates;
export type Payload<N extends TemplateName> = z.input<(typeof templates)[N]['payload']>;

export const isTemplateName = (name: string): name is TemplateName =>
	Object.hasOwn(templates, name);

/** A store's name on one line, so that it cannot add a header to an email. */
export const oneLine = (value: string) =>
	value
		.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
		.replace(/ {2,}/g, ' ')
		.trim();

const entities: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};
const escape = (value: string) => value.replace(/[&<>"']/g, (character) => entities[character]);

/** What a text message is made from. Nothing the customer typed is in it. */
export const orderText = z.strictObject({ link: webLink, number: z.string(), totalOre: ore });
export type OrderText = z.input<typeof orderText>;
export const textTemplate = 'order-sms';

/** A text message as it is sent. Null if it does not fit in one; throws for a wrong payload. */
export function renderText(
	name: string,
	payload: unknown,
	locale: 'sv' | 'en',
	store: Pick<MessageStore, 'name'>
): string | null {
	if (name !== textTemplate) throw new Error('Unknown template');
	const { link, number, totalOre } = orderText.parse(payload);
	const values = { number, total: formatAmount(totalOre, locale), link };
	return fitSms(
		oneLine(store.name),
		(storeName) => m.sms_order({ ...values, store: storeName }, { locale }),
		m.sms_order_unnamed(values, { locale })
	);
}

/** The message as it is sent. Throws if the template or payload is not what it should be. */
export function render(
	name: string,
	payload: unknown,
	locale: 'sv' | 'en',
	store: MessageStore
): Rendered {
	if (!isTemplateName(name)) throw new Error('Unknown template');
	const found = templates[name];
	const storeName = oneLine(store.name);
	// Each template is written from what its own schema gives.
	const write = found.write as (data: unknown, store: string, locale: 'sv' | 'en') => Content;
	const {
		subject,
		paragraphs,
		link,
		sections = []
	} = write(found.payload.parse(payload), storeName, locale);
	const colour =
		storeShades(store.brandColor, store.accentColor).shades['brand-800'] ??
		templateShades['brand-800'];
	const [first, ...rest] = paragraphs;

	const parts = sections.map(({ heading, lines }) => [heading, ...lines].join('\n'));
	const linked = link ? [`${link.label}: ${link.url}`] : [];
	const text = [first, ...linked, ...rest, ...parts, storeName].join('\n\n');
	const button = link
		? `\n<p><a href="${escape(link.url)}" style="color: ${colour}; font-weight: bold">${escape(link.label)}</a></p>`
		: '';
	const htmlParts = sections.map(
		({ heading, lines }) =>
			`\n<h2 style="font-size: 16px">${escape(heading)}</h2>\n<p>${lines.map(escape).join('<br>\n')}</p>`
	);
	const html = `<!doctype html>
<html lang="${locale}">
<head><meta charset="utf-8"><title>${escape(subject)}</title></head>
<body style="font-family: sans-serif; line-height: 1.5">
<h1 style="color: ${colour}; font-size: 20px">${escape(storeName)}</h1>
<p>${escape(first)}</p>${button}
${rest.map((paragraph) => `<p>${escape(paragraph)}</p>`).join('\n')}${htmlParts.join('')}
</body>
</html>`;
	return { subject, text, html };
}
