// The words for what is wrong with a setting.
import type { SettingsProblem } from '#lib/domain/store-settings.ts';
import { m } from '#lib/paraglide/messages.js';

const text: Record<SettingsProblem, () => string> = {
	required: m.admin_product_error_required,
	'too-long': m.admin_product_error_too_long,
	colour: m.admin_settings_error_colour,
	amount: m.admin_product_error_amount,
	email: m.admin_settings_error_email,
	address: m.admin_settings_error_address,
	prefix: m.admin_settings_error_prefix,
	language: m.admin_product_error_required
};

export const problemText = (problem: SettingsProblem | undefined) => problem && text[problem]();
