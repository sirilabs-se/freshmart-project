// What the sign-in forms share: the texts for problems, and how a form is sent with JavaScript.
import { tick } from 'svelte';
import type { SubmitFunction } from '$app/forms';
import { maxLengths, type Field, type Problems } from '#lib/domain/account.ts';
import { m } from '#lib/paraglide/messages.js';
import type { AccountForm } from '../types.ts';

export function fieldText(data: FormData, name: Field) {
	const value = data.get(name);
	return typeof value === 'string' ? value : '';
}

/** What to say about an empty field, other than a password. */
const empty: Partial<Record<Field, () => string>> = {
	email: () => m.email_empty(),
	confirmPassword: () => m.confirm_empty(),
	current: () => m.current_empty(),
	firstName: () => m.first_name_empty(),
	lastName: () => m.last_name_empty(),
	phone: () => m.phone_empty(),
	label: () => m.address_label_empty(),
	street: () => m.street_empty(),
	postcode: () => m.postcode_empty(),
	city: () => m.city_empty()
};

export function fieldError(problems: Problems, field: Field, newPassword = false) {
	switch (problems[field]) {
		case 'empty':
			return empty[field]?.() ?? (newPassword ? m.password_new_empty() : m.password_empty());
		case 'invalid':
			if (field === 'phone') return m.phone_invalid();
			if (field === 'postcode') return m.postcode_invalid();
			if (field === 'email') return m.email_invalid();
			return m.text_invalid();
		case 'wrong':
			return m.current_wrong();
		case 'weak':
			return m.password_weak();
		case 'too-long':
			if (field === 'password' || field === 'current' || field === 'deletePassword') {
				return m.password_too_long();
			}
			return m.text_too_long({
				max: maxLengths[field as keyof typeof maxLengths]
			});
		case 'mismatch':
			return m.confirm_mismatch();
		case 'unaccepted':
			return m.terms_unaccepted();
		default:
			return undefined;
	}
}

/** The message above the form, for what is not about one field. */
export function formError(form: (Pick<AccountForm, 'minutes'> & { problem?: string }) | null) {
	if (form?.problem === 'wrong') return m.wrong_sign_in();
	if (form?.problem === 'unconfirmed') return m.unconfirmed();
	if (form?.problem === 'too-many') return m.too_many({ minutes: form.minutes ?? 1 });
	return undefined;
}

const focusProblem = (form: HTMLFormElement) =>
	form
		.querySelector<HTMLElement>(
			'[aria-invalid="true"], input[type="checkbox"][data-invalid], [role="alert"]'
		)
		?.focus();

/**
 * For `use:enhance`. `check` runs the rules before anything is sent and returns true if the form
 * may go. After an answer the fields keep what was typed, except the passwords, and the first
 * problem gets the focus, as without JavaScript. With `lost`, a lost connection leaves the form
 * as it is and is told to it.
 */
export function enhanceAccountForm(
	check: (data: FormData) => boolean,
	done: () => void = () => {},
	lost?: (lost: boolean) => void
): SubmitFunction {
	return async ({ formData, formElement, cancel }) => {
		if (!check(formData)) {
			cancel();
			await tick();
			focusProblem(formElement);
			return;
		}
		return async ({ result, update }) => {
			lost?.(result.type === 'error');
			if (lost && result.type === 'error') return;
			await update({ reset: false });
			done();
			if (result.type !== 'failure') return;
			for (const input of formElement.querySelectorAll<HTMLInputElement>('[data-password] input')) {
				input.value = '';
				// For what follows the value, such as the strength of a new password.
				input.dispatchEvent(new Event('input', { bubbles: true }));
			}
			await tick();
			focusProblem(formElement);
		};
	};
}
