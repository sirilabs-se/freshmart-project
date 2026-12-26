// A platform form sent by the script: one at a time, and a lost connection keeps what is typed.
import { tick } from 'svelte';
import type { SubmitFunction } from '$app/forms';

export function createSender() {
	let busy = $state(false);
	let lost = $state(false);
	const send: SubmitFunction = ({ formElement, cancel }) => {
		if (busy) return cancel();
		busy = true;
		lost = false;
		return async ({ result, update }) => {
			busy = false;
			// Nothing was sent: the page stays as it is, with what was typed.
			if (result.type === 'error') lost = true;
			else await update({ reset: false });
			await tick();
			formElement.querySelector<HTMLElement>('[role="alert"], [aria-invalid="true"]')?.focus();
		};
	};
	return {
		send,
		get lost() {
			return lost;
		}
	};
}
