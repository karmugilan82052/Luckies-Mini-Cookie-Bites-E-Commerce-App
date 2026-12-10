import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cart } from '#lib/stores/cart.svelte';
import {
	formatINR,
	getOrderStatusBadgeClass,
	getPaymentStatusBadgeClass,
	slugify
} from '#lib/utils/format';
import { INITIAL_CATALOGUE_SEED } from '#lib/config/catalogue-seed';
import { groupProductsByFlavour } from '#lib/utils/catalogue';
import { checkoutCustomerSchema } from '#lib/validation/schemas';
import { POST as adminCreateProduct } from '../routes/api/admin/products/+server';
import { POST as adminSeed } from '../routes/api/admin/seed/+server';
import { POST as whatsappOrderPost } from '../routes/api/orders/whatsapp/+server';
import { POST as razorpayCreateOrderPost } from '../routes/api/payments/razorpay/create-order/+server';
import { load as adminLayoutLoad } from '../routes/admin/+layout.server';
import { load as checkoutLoad } from '../routes/checkout/+page.server';
import type { Product } from '#lib/types';

const sampleProduct: Product = {
	id: 'pista-mini-cookie-bites-100g',
	name: 'Pista Mini Cookie Bites',
	slug: 'pista-mini-cookie-bites-100g',
	description: 'Signature Pista mini cookie bites',
	flavour: 'Pista',
	weight: '100g',
	price: 89,
	images: [],
	category: 'Mini Cookies',
	stock: 3,
	active: true,
	featured: true,
	createdAt: 1000,
	updatedAt: 1000
};

describe('Cart Store & Formatting Utilities', () => {
	it('adds items, respects maxStock, updates quantities, and clears cleanly', () => {
		cart.clear();
		expect(cart.count).toBe(0);
		expect(cart.subtotal).toBe(0);

		expect(cart.addItem(sampleProduct, 2)).toBe(true);
		expect(cart.count).toBe(2);
		expect(cart.subtotal).toBe(178);

		// Attempting to exceed stock (3) clamps to 3
		cart.addItem(sampleProduct, 5);
		expect(cart.count).toBe(3);
		expect(cart.subtotal).toBe(267);

		cart.updateQuantity(sampleProduct.id, 1);
		expect(cart.count).toBe(1);
		expect(cart.subtotal).toBe(89);

		cart.setCoupon('LUCKIES10', 10);
		expect(cart.couponCode).toBe('LUCKIES10');
		expect(cart.discountAmount).toBe(10);

		cart.removeItem(sampleProduct.id);
		expect(cart.count).toBe(0);
		expect(cart.couponCode).toBe('');
	});

	it('prevents adding inactive or out-of-stock products', () => {
		cart.clear();
		expect(cart.addItem({ ...sampleProduct, stock: 0 }, 1)).toBe(false);
		expect(cart.addItem({ ...sampleProduct, active: false }, 1)).toBe(false);
		expect(cart.count).toBe(0);
	});

	it('formats INR currency, slugs, and status badge classes', () => {
		expect(formatINR(199)).toBe('₹199');
		expect(slugify('Red Velvet Mini Cookie Bites 250g')).toBe('red-velvet-mini-cookie-bites-250g');
		expect(getOrderStatusBadgeClass('DELIVERED')).toContain('emerald');
		expect(getPaymentStatusBadgeClass('PAID')).toContain('emerald');
	});
});

describe('Admin Endpoint Authorization Guards', () => {
	it('rejects unauthenticated requests to admin endpoints with 401', async () => {
		await expect(
			adminSeed({
				locals: { user: null }
			} as unknown as Parameters<typeof adminSeed>[0])
		).rejects.toMatchObject({ status: 401 });

		await expect(
			adminCreateProduct({
				locals: { user: null },
				request: new Request('http://localhost/api/admin/products', { method: 'POST' })
			} as unknown as Parameters<typeof adminCreateProduct>[0])
		).rejects.toMatchObject({ status: 401 });
	});

	it('rejects non-admin customer requests to admin endpoints with 403', async () => {
		const customerLocals = {
			user: {
				uid: 'cust_1',
				email: 'cust@example.com',
				name: 'Customer',
				role: 'customer' as const,
				admin: false
			}
		};

		await expect(
			adminSeed({
				locals: customerLocals
			} as unknown as Parameters<typeof adminSeed>[0])
		).rejects.toMatchObject({ status: 403 });

		await expect(
			adminCreateProduct({
				locals: customerLocals,
				request: new Request('http://localhost/api/admin/products', { method: 'POST' })
			} as unknown as Parameters<typeof adminCreateProduct>[0])
		).rejects.toMatchObject({ status: 403 });
	});

	it('redirects unauthenticated /admin visits to /account and returns 404 to non-admin users', async () => {
		await expect(
			adminLayoutLoad({
				locals: { user: null },
				url: new URL('http://localhost/admin')
			} as unknown as Parameters<typeof adminLayoutLoad>[0])
		).rejects.toMatchObject({ status: 303, location: '/account?next=%2Fadmin' });

		await expect(
			adminLayoutLoad({
				locals: {
					user: {
						uid: 'cust_1',
						email: 'cust@example.com',
						name: 'Customer',
						role: 'customer',
						admin: false
					}
				},
				url: new URL('http://localhost/admin')
			} as unknown as Parameters<typeof adminLayoutLoad>[0])
		).rejects.toMatchObject({ status: 404 });
	});

	it('requires login for checkout page and purchase endpoints', async () => {
		await expect(
			checkoutLoad({
				locals: { user: null }
			} as unknown as Parameters<typeof checkoutLoad>[0])
		).rejects.toMatchObject({ status: 303, location: '/account?next=%2Fcheckout' });

		await expect(
			whatsappOrderPost({
				locals: { user: null },
				request: new Request('http://localhost/api/orders/whatsapp', { method: 'POST' }),
				getClientAddress: () => '127.0.0.1'
			} as unknown as Parameters<typeof whatsappOrderPost>[0])
		).rejects.toMatchObject({ status: 401 });

		await expect(
			razorpayCreateOrderPost({
				locals: { user: null },
				request: new Request('http://localhost/api/payments/razorpay/create-order', {
					method: 'POST'
				}),
				getClientAddress: () => '127.0.0.1'
			} as unknown as Parameters<typeof razorpayCreateOrderPost>[0])
		).rejects.toMatchObject({ status: 401 });
	});
});

describe('Flavour Grouping & Pickup Checkout Validation', () => {
	it('groups core flavours by weight in ascending gram order', () => {
		const groups = groupProductsByFlavour(INITIAL_CATALOGUE_SEED);
		const pistaGroup = groups.find((g) => g.flavour === 'Pista' && g.category === 'Mini Cookies');
		expect(pistaGroup).toBeDefined();
		expect(pistaGroup?.variants.map((v) => v.weight)).toEqual(['50g', '100g', '250g', '500g']);
		expect(pistaGroup?.defaultVariant.weight).toBe('100g');
	});

	it('allows Store Pickup without street address/PIN code while enforcing them for Delivery', () => {
		const pickup = checkoutCustomerSchema.safeParse({
			name: 'Priya',
			phone: '9876543210',
			email: 'priya@example.com',
			deliveryType: 'PICKUP',
			address: '',
			city: '',
			state: '',
			pincode: ''
		});
		expect(pickup.success).toBe(true);

		const deliveryMissingAddress = checkoutCustomerSchema.safeParse({
			name: 'Priya',
			phone: '9876543210',
			email: 'priya@example.com',
			deliveryType: 'DELIVERY',
			address: '',
			city: '',
			state: '',
			pincode: ''
		});
		expect(deliveryMissingAddress.success).toBe(false);
	});
});

describe('Vite Lucide Direct Import Rewrite Guard', () => {
	it('ensures no src file leaves unresolved value imports from @lucide/svelte barrel', () => {
		const distRoot = path.resolve(process.cwd(), 'node_modules/@lucide/svelte/dist');
		const iconSlugMap = new Map<string, string>();
		for (const rel of [
			'icons/index.js',
			'aliases/aliases.js',
			'aliases/prefixed.js',
			'aliases/suffixed.js'
		]) {
			const file = path.join(distRoot, rel);
			if (!fs.existsSync(file)) continue;
			const src = fs.readFileSync(file, 'utf8');
			const re =
				/default\s+as\s+(\w+)\s*\}\s*from\s*['"][^'"]*\/([a-z0-9-]+)\.(?:svelte|js)['"]/g;
			let m: RegExpExecArray | null;
			while ((m = re.exec(src)) !== null) {
				if (!iconSlugMap.has(m[1])) iconSlugMap.set(m[1], m[2]);
			}
		}

		const srcRoot = path.resolve(process.cwd(), 'src');
		const unresolved: string[] = [];

		function walk(dir: string) {
			for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
				const full = path.join(dir, entry.name);
				if (entry.isDirectory()) walk(full);
				else if (full.endsWith('.svelte') || full.endsWith('.ts')) {
					const code = fs.readFileSync(full, 'utf8');
					if (!code.includes('@lucide/svelte')) continue;
					const importRegex = /import\s*\{([^{}]*?)\}\s*from\s*['"]@lucide\/svelte['"]\s*;?/g;
					let m: RegExpExecArray | null;
					while ((m = importRegex.exec(code)) !== null) {
						const specs = m[1]
							.split(',')
							.map((s) => s.trim())
							.filter(Boolean);
						for (const spec of specs) {
							if (spec.startsWith('type ')) continue;
							const asMatch = spec.match(/^(\w+)\s+as\s+(\w+)$/);
							const importedName = asMatch ? asMatch[1] : spec;
							if (!iconSlugMap.has(importedName)) {
								unresolved.push(`${full}: ${importedName}`);
							}
						}
					}
				}
			}
		}

		walk(srcRoot);
		expect(unresolved).toEqual([]);
	});
});

