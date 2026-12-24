// The language in the browser: the visitor's choice, otherwise the store's default language,
// which the server writes on <html>. Nothing is stored: only the footer's choice sets the cookie.
import { chosenLocale, strategyName } from '#lib/locale.ts';
import { defineCustomClientStrategy, toLocale } from '#lib/paraglide/runtime.js';

defineCustomClientStrategy(strategyName, {
	getLocale: () =>
		chosenLocale(document.cookie) ?? toLocale(document.documentElement.dataset.defaultLocale),
	setLocale: () => {}
});
