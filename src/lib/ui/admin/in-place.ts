// A button that changes something on the page it is on. After a form the focus goes to the top of
// the page, so it is put back; a lost connection is said on the page, which stays.
import { tick } from 'svelte';
import type { SubmitFunction } from '$app/forms';

export function inPlace(
	offline: (lost: boolean) => void,
	/** Where the focus goes, read after the page has changed. */
	focus: (form: HTMLFormElement) => HTMLElement | null | undefined
): SubmitFunction {
	return ({ formElement }) => {
		const held = formElement.contains(document.activeElement);
		return async ({ result, update }) => {
			offline(result.type === 'error');
			if (result.type === 'error') return;
			await update({ reset: false });
			await tick();
			if (held) focus(formElement)?.focus();
		};
	};
}
