// Stores with data, prepared as fm_platform, for the integration and browser tests.
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import {
	accounts,
	accountTokens,
	addresses,
	branches,
	branchProducts,
	cartItems,
	carts,
	categories,
	contentPages,
	deliveryAreas,
	notifications,
	orderEvents,
	orderItems,
	orders,
	priceHistory,
	productImports,
	promoCodes,
	products,
	sessions,
	tenantDomains,
	tenantSettings,
	tenants
} from '#lib/server/db/schema/index.ts';

export type TestStore = {
	tenantId: string;
	slug: string;
	name: string;
	branchId: string;
	deliveryAreaId: string;
	categoryId: string;
	productId: string;
	branchProductId: string;
	accountId: string;
	cartId: string;
	promoCodeId: string;
	orderId: string;
};

/**
 * Adds a store with settings, an unverified domain `<slug>.example.se`, a default branch and one
 * delivery area, a category with one draft product, its price and one past price, and an account with a session, a link, an address a cart with the product and a promo code, WELCOME, and an old order of the account. The slug is the label with a random ending, so each test file has its own stores.
 */
export async function addStore(platform: pg.Pool, label: string): Promise<TestStore> {
	const db = drizzle(platform);
	const slug = `${label}-${randomUUID().slice(0, 8)}`;
	return db.transaction(async (tx) => {
		const [tenant] = await tx
			.insert(tenants)
			.values({ slug, name: `Store ${slug}` })
			.returning();
		await tx.insert(tenantDomains).values({ tenantId: tenant.id, hostname: `${slug}.example.se` });
		await tx.insert(tenantSettings).values({ tenantId: tenant.id, orderPrefix: 'FM' });
		const [branch] = await tx
			.insert(branches)
			.values({ tenantId: tenant.id, name: `Branch ${label}`, isDefault: true })
			.returning();
		await tx
			.insert(contentPages)
			.values({ tenantId: tenant.id, slug: 'terms', locale: 'sv', body: `Terms of ${slug}` });
		const [area] = await tx
			.insert(deliveryAreas)
			.values({ tenantId: tenant.id, branchId: branch.id, postcodePrefix: '123' })
			.returning();
		const [category] = await tx
			.insert(categories)
			.values({ tenantId: tenant.id, slug: 'goods', name: 'Goods' })
			.returning();
		const [product] = await tx
			.insert(products)
			.values({
				tenantId: tenant.id,
				categoryId: category.id,
				slug: 'thing',
				name: 'Thing',
				vatClass: 'food'
			})
			.returning();
		const [branchProduct] = await tx
			.insert(branchProducts)
			.values({ tenantId: tenant.id, branchId: branch.id, productId: product.id, priceOre: 100 })
			.returning();
		await tx.insert(priceHistory).values({
			tenantId: tenant.id,
			branchProductId: branchProduct.id,
			priceOre: 100,
			validFrom: new Date('2025-01-01T00:00:00Z'),
			validTo: new Date('2025-02-01T00:00:00Z')
		});
		await tx.insert(productImports).values({
			tenantId: tenant.id,
			createdAt: new Date(),
			rows: { created: [], changed: [], unchanged: 0, faulty: 0, faults: [] }
		});
		const [account] = await tx
			.insert(accounts)
			.values({ tenantId: tenant.id, email: 'someone@example.com' })
			.returning();
		const later = new Date('2100-01-01T00:00:00Z');
		await tx
			.insert(sessions)
			.values({ tenantId: tenant.id, accountId: account.id, tokenHash: slug, expiresAt: later });
		await tx.insert(accountTokens).values({
			tenantId: tenant.id,
			accountId: account.id,
			purpose: 'verify_email',
			tokenHash: slug,
			expiresAt: later
		});
		await tx.insert(addresses).values({
			tenantId: tenant.id,
			accountId: account.id,
			label: 'Home',
			street: 'Teststreet 1',
			postcode: '12345',
			city: 'Town',
			isDefault: true
		});
		const [promoCode] = await tx
			.insert(promoCodes)
			.values({ tenantId: tenant.id, code: 'WELCOME', percent: 10 })
			.returning();
		const [cart] = await tx
			.insert(carts)
			.values({
				tenantId: tenant.id,
				branchId: branch.id,
				accountId: account.id,
				promoCodeId: promoCode.id,
				updatedAt: new Date()
			})
			.returning();
		await tx
			.insert(cartItems)
			.values({ tenantId: tenant.id, cartId: cart.id, productId: product.id, quantity: 1 });
		const [order] = await tx
			.insert(orders)
			.values({
				tenantId: tenant.id,
				branchId: branch.id,
				accountId: account.id,
				number: 'SEED',
				idempotencyKey: `seed-key-${slug}`,
				linkTokenHash: `seed-link-${slug}`,
				// Long ago, so that it counts for no popularity.
				placedAt: new Date('2020-01-01T00:00:00Z'),
				name: 'Someone',
				email: 'seed@example.com',
				street: 'Street 1',
				postcode: '12345',
				city: 'Town',
				subtotalOre: 2000,
				discountOre: 0,
				deliveryFeeOre: 0,
				totalOre: 2000,
				vatLines: [],
				locale: 'sv'
			})
			.returning();
		await tx.insert(orderItems).values({
			tenantId: tenant.id,
			orderId: order.id,
			productId: product.id,
			name: 'Product',
			sizeText: '500 g',
			unitPriceOre: 2000,
			vatClass: 'food',
			vatPercent: 12,
			quantityOrdered: 1,
			quantity: 1
		});
		await tx.insert(orderEvents).values({
			tenantId: tenant.id,
			orderId: order.id,
			type: 'placed',
			actorAccountId: account.id,
			createdAt: order.placedAt
		});
		// A message that is already sent, so that no worker takes it.
		await tx.insert(notifications).values({
			tenantId: tenant.id,
			channel: 'email',
			template: 'confirm-address',
			recipient: 'someone@example.com',
			payload: { link: 'https://example.com/' },
			locale: 'sv',
			status: 'sent',
			sentAt: new Date()
		});
		return {
			accountId: account.id,
			cartId: cart.id,
			promoCodeId: promoCode.id,
			orderId: order.id,
			categoryId: category.id,
			productId: product.id,
			branchProductId: branchProduct.id,
			tenantId: tenant.id,
			slug,
			name: tenant.name,
			branchId: branch.id,
			deliveryAreaId: area.id
		};
	});
}
