// The address chosen in the header, for a page that shows addresses of its own, such as the
// checkout. Shared through context, never as a module-level value.
import { getContext, setContext } from 'svelte';
import type { Address } from './templates/types.ts';

const key = Symbol('delivery');

export class DeliveryState {
	/** Replaced at each choice. */
	chosen: Address | null = $state.raw(null);
}

export const setDelivery = () => setContext(key, new DeliveryState());
export const getDelivery = () => getContext<DeliveryState>(key);
