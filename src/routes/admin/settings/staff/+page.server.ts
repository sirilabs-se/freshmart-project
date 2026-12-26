import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { formatDate } from '#lib/domain/format-date.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { inviteForm, normalizedEmail } from '#lib/server/account-input.ts';
import { textField } from '#lib/server/admin-form.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	changeRole,
	invite,
	removeStaff,
	resendInvite,
	staffList,
	withdrawInvite,
	type InviteOutcome,
	type StaffChange
} from '#lib/server/modules/accounts/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import { minutesUntil, visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

const id = z.uuid();
const done = ['invited', 'changed', 'removed', 'withdrawn', 'used'] as const;

export const load: PageServerLoad = async (event) => {
	const { storeId, id: actor } = requireOwner(event);
	const locale = getLocale();
	const { people, invites } = await withTenant(storeId, (tx) => staffList(tx, new Date()));
	return {
		people: people.map(({ lastActiveAt, ...person }) => ({
			...person,
			self: person.id === actor,
			lastActive: lastActiveAt ? formatDate(lastActiveAt, locale) : null
		})),
		invites: invites.map(({ expiresAt, ...each }) => ({
			...each,
			expires: formatDate(expiresAt, locale)
		})),
		done: done.find((what) => event.url.searchParams.has(what)) ?? null
	};
};

/** The id in the form's field `id`. */
function idOf(data: FormData) {
	const parsed = id.safeParse(data.get('id'));
	if (!parsed.success) error(400);
	return parsed.data;
}

/** An invite's email is in the store's own language. */
const inviteVisit = (event: RequestEvent) => ({
	...visitOf(event),
	locale: event.locals.store!.defaultLocale
});

function answer(outcome: InviteOutcome, values: { email: string; role: string }) {
	// The one who asked is no owner any more.
	if (outcome.status === 'not-owner') error(403);
	if (outcome.status === 'done') redirect(303, '/admin/settings/staff?invited');
	if (outcome.status === 'too-many')
		return fail(429, {
			values,
			problem: outcome.status,
			minutes: minutesUntil(outcome.retryAt, new Date())
		});
	return fail(409, { values, problem: outcome.status });
}

function changed(outcome: StaffChange, what: 'changed' | 'removed') {
	if (outcome === 'done') redirect(303, `/admin/settings/staff?${what}`);
	// The one who asked is no owner any more.
	if (outcome === 'not-owner') error(403);
	return fail(409, { problem: outcome });
}

export const actions: Actions = {
	invite: async (event) => {
		const { id: actor } = requireOwner(event);
		const data = await event.request.formData();
		const values = {
			email: textField.parse(data.get('email')),
			role: textField.parse(data.get('role'))
		};
		const input = inviteForm.safeParse(values);
		const email = input.success ? normalizedEmail(input.data.email) : null;
		if (!input.success || !email) return fail(400, { values, problem: 'email' as const });
		return answer(await invite(inviteVisit(event), actor, email, input.data.role), values);
	},
	resend: async (event) => {
		const { id: actor } = requireOwner(event);
		const inviteId = idOf(await event.request.formData());
		const outcome = await resendInvite(inviteVisit(event), actor, inviteId);
		return answer(outcome, { email: '', role: 'staff' });
	},
	withdraw: async (event) => {
		const { storeId, id: actor } = requireOwner(event);
		const inviteId = idOf(await event.request.formData());
		const outcome = await withTenant(storeId, (tx) =>
			withdrawInvite(tx, actor, inviteId, new Date())
		);
		if (outcome === 'not-owner') error(403);
		redirect(303, `/admin/settings/staff?${outcome === 'used' ? 'used' : 'withdrawn'}`);
	},
	role: async (event) => {
		const { storeId, id: actor } = requireOwner(event);
		const data = await event.request.formData();
		const target = idOf(data);
		const role = z.enum(['staff', 'owner']).safeParse(data.get('role'));
		if (!role.success) error(400);
		return changed(
			await withTenant(storeId, (tx) => changeRole(tx, actor, target, role.data)),
			'changed'
		);
	},
	remove: async (event) => {
		const { storeId, id: actor } = requireOwner(event);
		const target = idOf(await event.request.formData());
		return changed(await withTenant(storeId, (tx) => removeStaff(tx, actor, target)), 'removed');
	}
};
