// What /dev/messages shows and does. Only used when DEV_PAGES is on.
import { readPlatform, withTenant } from '#lib/server/db/index.ts';
import { listStores, messageStore } from '#lib/server/modules/tenancy/index.ts';
import { addMessage, newestMessages, render, renderText } from '#lib/server/notifications/index.ts';

const shown = 50;
/** The stores of `npm run db:sample`. */
const samples = ['freshmart', 'akes-livs'];

export async function recentMessages() {
	const stores = await readPlatform(listStores);
	const perStore = await Promise.all(
		stores.map(({ id, name }) =>
			withTenant(id, async (tx) => {
				const found = await newestMessages(tx, shown);
				if (!found.length) return [];
				const store = await messageStore(tx);
				return found.map(({ payload, ...message }) => {
					let written = null;
					try {
						const locale = message.locale as 'sv';
						if (payload && message.channel === 'sms') {
							const text = renderText(message.template, payload, locale, store);
							if (text !== null) written = { subject: null, text, html: null };
						} else if (payload) {
							written = render(message.template, payload, locale, store);
						}
					} catch {
						// A payload of an older form is not shown.
					}
					return { ...message, store: name, written };
				});
			})
		)
	);
	return perStore
		.flat()
		.sort((a, b) => b.id.localeCompare(a.id))
		.slice(0, shown);
}

/** Adds "Confirm your address" for a sample store. False if there is none. */
export async function addTestMessage(platformDomain: string, url: URL): Promise<boolean> {
	const stores = await readPlatform(listStores);
	const store = samples.flatMap((slug) => stores.filter((each) => each.slug === slug))[0];
	if (!store) return false;
	const link = new URL('/verify-email?token=test', url);
	link.hostname = `${store.slug}.${platformDomain}`;
	await withTenant(store.id, (tx) =>
		addMessage(tx, {
			template: 'confirm-address',
			recipient: 'test@example.com',
			payload: { link: link.href },
			locale: 'sv'
		})
	);
	return true;
}
