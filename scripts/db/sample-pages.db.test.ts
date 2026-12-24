import { afterAll, describe, expect, it } from 'vitest';
import { platformPool } from '../../tests/db/connections.ts';
import { testEnv } from '../../tests/db/env.ts';
import { addSampleStores } from './sample.ts';

const platform = platformPool();
afterAll(() => platform.end());

describe('the sample texts', () => {
	const pages = async () =>
		(
			await platform.query<{ slug: string; store: string; locale: string; id: string }>(
				`select c.id, t.slug as store, c.slug, c.locale from content_pages c
					join tenants t on t.id = c.tenant_id
					where t.slug in ('freshmart', 'akes-livs') order by 2, 3, 4`
			)
		).rows;

	it('are the same rows after the command has run twice', async () => {
		await addSampleStores(testEnv.DATABASE_PLATFORM_URL!);
		const first = await pages();
		await addSampleStores(testEnv.DATABASE_PLATFORM_URL!);
		expect(await pages()).toEqual(first);
		expect(first.filter((page) => page.store === 'freshmart')).toHaveLength(10);
		expect(first.filter((page) => page.store === 'akes-livs').map((p) => p.slug)).toEqual([
			'delivery',
			'privacy',
			'returns',
			'terms'
		]);
	});
});
