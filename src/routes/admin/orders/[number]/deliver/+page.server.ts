// "Deliver" on a page of its own, for without JavaScript. The payment sheet sends to the same
// actions.
import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { deliveryFailReasons, paymentMethods } from '#lib/domain/order.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	cancelAsStaff,
	deliverOrder,
	staffOrder,
	type StaffOutcome
} from '#lib/server/modules/ordering/index.ts';
import { requireStaff } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

/** The id of the newest event that the page showed. */
const seen = z
	.union([z.uuid(), z.literal('')])
	.catch('')
	.transform((id) => id || null);
// Only these are read: an amount that someone adds to the form counts for nothing.
const deliverForm = z.object({ method: z.enum(paymentMethods), seen });
const failForm = z.object({ reason: z.enum(deliveryFailReasons), seen });

const actorOf = (event: RequestEvent) => {
	const { id, role, storeId } = requireStaff(event);
	return { storeId, actor: { accountId: id, role } };
};

export const load: PageServerLoad = async (event) => {
	const { storeId, actor } = actorOf(event);
	const order = await withTenant(storeId, (tx) => staffOrder(tx, actor, event.params.number));
	if (!order) error(404);
	const { number, name, status, totalOre, cashOre, lastEventId } = order;
	return { order: { number, name, status, totalOre, cashOre, lastEventId } };
};

function refused(outcome: StaffOutcome) {
	if (outcome.status === 'not-found') error(404);
	return fail(409, {
		problem: outcome.status,
		by: outcome.status === 'changed' ? outcome.by : null
	});
}

export const actions: Actions = {
	deliver: async (event) => {
		const { storeId, actor } = actorOf(event);
		const input = deliverForm.safeParse(Object.fromEntries(await event.request.formData()));
		if (!input.success) return fail(400, { methodMissing: true });
		const number = event.params.number;
		const outcome = await withTenant(storeId, (tx) =>
			deliverOrder(tx, actor, { number, ...input.data, now: new Date() })
		);
		return outcome.status === 'done' ? { done: 'delivered' as const } : refused(outcome);
	},
	cancel: async (event) => {
		const { storeId, actor } = actorOf(event);
		const input = failForm.safeParse(Object.fromEntries(await event.request.formData()));
		if (!input.success) return fail(400, { reasonMissing: true });
		const number = event.params.number;
		const outcome = await withTenant(storeId, (tx) =>
			cancelAsStaff(tx, actor, { number, ...input.data, now: new Date() })
		);
		return outcome.status === 'done' ? { done: 'cancelled' as const } : refused(outcome);
	}
};
