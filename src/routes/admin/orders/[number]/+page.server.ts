import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { cancelReasons } from '#lib/domain/order.ts';
import { withTenant, type TenantTx } from '#lib/server/db/index.ts';
import {
	cancelAsStaff,
	moveOrder,
	staffOrder,
	type Actor,
	type StaffOutcome
} from '#lib/server/modules/ordering/index.ts';
import { requireStaff } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

/** The id of the newest event that the page showed. */
const seen = z
	.union([z.uuid(), z.literal('')])
	.catch('')
	.transform((id) => id || null);
const moveForm = z.object({ to: z.enum(['packed', 'out_for_delivery']), seen });
const cancelForm = z.object({ reason: z.enum(cancelReasons), seen });

export const load: PageServerLoad = async (event) => {
	const { id, role, storeId } = requireStaff(event);
	const order = await withTenant(storeId, (tx) =>
		staffOrder(tx, { accountId: id, role }, event.params.number)
	);
	if (!order) error(404);
	// `cancel` in the address: without JavaScript the question is asked on the page.
	return { order, asked: event.url.searchParams.has('cancel'), now: new Date() };
};

/** Runs one step on the order, and answers what the page says about it. */
async function step(
	{ storeId }: { storeId: string },
	actor: Actor,
	done: 'packed' | 'out_for_delivery' | 'cancelled',
	run: (tx: TenantTx, actor: Actor) => Promise<StaffOutcome>
) {
	const outcome = await withTenant(storeId, (tx) => run(tx, actor));
	if (outcome.status === 'not-found') error(404);
	if (outcome.status === 'done') return { done };
	return fail(409, {
		problem: outcome.status,
		by: outcome.status === 'changed' ? outcome.by : null
	});
}

const actorOf = (event: RequestEvent) => {
	const { id, role, storeId } = requireStaff(event);
	return { storeId, actor: { accountId: id, role } };
};

export const actions: Actions = {
	move: async (event) => {
		const { storeId, actor } = actorOf(event);
		const input = moveForm.safeParse(Object.fromEntries(await event.request.formData()));
		if (!input.success) error(400);
		const number = event.params.number;
		return step({ storeId }, actor, input.data.to, (tx, who) =>
			moveOrder(tx, who, { number, ...input.data, now: new Date() })
		);
	},
	cancel: async (event) => {
		const { storeId, actor } = actorOf(event);
		const input = cancelForm.safeParse(Object.fromEntries(await event.request.formData()));
		if (!input.success) return fail(400, { reasonMissing: true });
		const number = event.params.number;
		return step({ storeId }, actor, 'cancelled', (tx, who) =>
			cancelAsStaff(tx, who, { number, ...input.data, now: new Date() })
		);
	}
};
