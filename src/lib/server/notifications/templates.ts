// Every message there is: its name, what it is made from, and how it is written. The finished text
// is never stored, only the payload.
import { z } from 'zod';
import { storeShades, templateShades } from '#lib/domain/brand-colours.ts';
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

type Content = { subject: string; paragraphs: string[]; link: { label: string; url: string } };

const webLink = z.url({ protocol: /^https?$/ });

function template<S extends z.ZodType>(
	payload: S,
	write: (payload: z.output<S>, store: string, locale: 'sv' | 'en') => Content
) {
	return { payload, write };
}

export const templates = {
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
	const { subject, paragraphs, link } = found.write(
		found.payload.parse(payload),
		storeName,
		locale
	);
	const colour =
		storeShades(store.brandColor, store.accentColor).shades['brand-800'] ??
		templateShades['brand-800'];
	const [first, ...rest] = paragraphs;

	const text = [first, `${link.label}: ${link.url}`, ...rest, storeName].join('\n\n');
	const html = `<!doctype html>
<html lang="${locale}">
<head><meta charset="utf-8"><title>${escape(subject)}</title></head>
<body style="font-family: sans-serif; line-height: 1.5">
<h1 style="color: ${colour}; font-size: 20px">${escape(storeName)}</h1>
<p>${escape(first)}</p>
<p><a href="${escape(link.url)}" style="color: ${colour}; font-weight: bold">${escape(link.label)}</a></p>
${rest.map((paragraph) => `<p>${escape(paragraph)}</p>`).join('\n')}
</body>
</html>`;
	return { subject, text, html };
}
