// The tunnel's name in tenant_domains, so that the hostname lookup, redirects and links in
// messages work as for any store's own domain. Runs as fm_platform.
import type pg from 'pg';

const tunnelSuffix = '%.trycloudflare.com';

/** Why the store cannot go online, or undefined. */
export async function storeProblem(client: pg.Client, slug: string): Promise<string | undefined> {
	const { rows } = await client.query<{ primary: string | null }>(
		`select (select hostname from tenant_domains d
			where d.tenant_id = t.id and d.is_primary and d.hostname not like $2) as primary
		from tenants t where t.slug = $1`,
		[slug, tunnelSuffix]
	);
	if (!rows.length) return `There is no store "${slug}". Run npm run online:setup first.`;
	if (rows[0].primary)
		return `The store "${slug}" has another primary domain, so it is left as it is.`;
	return undefined;
}

/** Makes `hostname` the store's verified primary domain in place of its earlier tunnel names. */
export async function saveTunnelName(client: pg.Client, slug: string, hostname: string) {
	await client.query('begin');
	try {
		const problem = await storeProblem(client, slug);
		if (problem) throw new Error(problem);
		const { rows } = await client.query<{ id: string }>('select id from tenants where slug = $1', [
			slug
		]);
		const tenantId = rows[0].id;
		await client.query('delete from tenant_domains where tenant_id = $1 and hostname like $2', [
			tenantId,
			tunnelSuffix
		]);
		await client.query(
			`insert into tenant_domains (tenant_id, hostname, is_primary, verified_at)
			values ($1, $2, true, now())`,
			[tenantId, hostname]
		);
		await client.query('commit');
	} catch (error) {
		await client.query('rollback');
		throw error;
	}
}
