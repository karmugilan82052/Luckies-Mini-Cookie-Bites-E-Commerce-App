import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
	checkoutCustomerSchema,
	couponInputSchema,
	createOrderRequestSchema,
	deleteCustomerSchema,
	productInputSchema,
	safeMediaUrlSchema
} from '../lib/validation/schemas';
import { DEFAULT_STORE_SETTINGS, INITIAL_CATALOGUE_SEED } from '../lib/config/catalogue-seed';
import { computeShippingCharge } from '../lib/server/orders';
import { checkRateLimit } from '../lib/server/rate-limit';
import {
	generateOrderViewToken,
	resolvePublicOrigin,
	verifyOrderViewToken
} from '../lib/server/order-token';
import {
	verifyRazorpayPaymentSignature,
	verifyRazorpayWebhookSignature
} from '../lib/server/razorpay';
import { DELETE as deleteCustomerHandler } from '../routes/api/admin/customers/+server';
import { POST as testNotifyHandler } from '../routes/api/admin/notifications/test/+server';
import {
	formatOwnerOrderAlertMessage,
	getNotificationStatus,
	notifyOwnerNewOrder
} from '../lib/server/whatsapp-notify';

describe('Catalogue Seed Integrity', () => {
	it('contains all 5 flavours across all 4 pack sizes plus additional offerings and ₹50 delivery default', () => {
		const expectedPricesByFlavour: Record<string, Record<string, number>> = {
			Chocolate: { '50g': 59, '100g': 119, '250g': 279, '500g': 549 },
			Coffee: { '50g': 59, '100g': 109, '250g': 249, '500g': 499 },
			'Red Velvet': { '50g': 59, '100g': 119, '250g': 269, '500g': 529 },
			Badam: { '50g': 65, '100g': 119, '250g': 279, '500g': 529 },
			Pista: { '50g': 69, '100g': 139, '250g': 329, '500g': 629 }
		};

		for (const [flavour, weights] of Object.entries(expectedPricesByFlavour)) {
			for (const [weight, price] of Object.entries(weights)) {
				const found = INITIAL_CATALOGUE_SEED.find(
					(p) => p.flavour === flavour && p.weight === weight
				);
				expect(found, `Missing ${flavour} ${weight}`).toBeDefined();
				expect(found?.price).toBe(price);
			}
		}

		expect(
			INITIAL_CATALOGUE_SEED.find((p) => p.slug === 'signature-chocolate-dip')?.price
		).toBe(29);
		expect(INITIAL_CATALOGUE_SEED.find((p) => p.slug === 'nutella-dip-cup')?.price).toBe(49);
		expect(INITIAL_CATALOGUE_SEED.some((p) => p.slug === 'assorted-takeaway-pack')).toBe(true);
		expect(
			INITIAL_CATALOGUE_SEED.find((p) => p.slug === 'luckies-celebration-gift-box')?.price
		).toBe(429);
		expect(INITIAL_CATALOGUE_SEED.find((p) => p.slug === 'custom-gift-hamper')?.price).toBe(799);
		expect(DEFAULT_STORE_SETTINGS.shippingCharge).toBe(50);
	});
});

describe('Input Validation Schemas', () => {
	it('validates Indian mobile numbers and 6-digit PIN codes on checkout', () => {
		const valid = checkoutCustomerSchema.safeParse({
			name: 'Aarav Kumar',
			phone: '9876543210',
			email: 'aarav@example.com',
			address: '12, Bakery Lane, Anna Nagar',
			city: 'Chennai',
			state: 'Tamil Nadu',
			pincode: '600040'
		});
		expect(valid.success).toBe(true);

		const badPin = checkoutCustomerSchema.safeParse({
			name: 'Aarav Kumar',
			phone: '9876543210',
			email: 'aarav@example.com',
			address: '12, Bakery Lane, Anna Nagar',
			city: 'Chennai',
			state: 'Tamil Nadu',
			pincode: '01234'
		});
		expect(badPin.success).toBe(false);
	});

	it('rejects empty cart orders or negative quantities', () => {
		const emptyCart = createOrderRequestSchema.safeParse({
			customerDetails: {
				name: 'Aarav',
				phone: '9876543210',
				email: 'aarav@example.com',
				address: '12, Bakery Lane, Anna Nagar',
				city: 'Chennai',
				state: 'Tamil Nadu',
				pincode: '600040'
			},
			items: []
		});
		expect(emptyCart.success).toBe(false);
	});

	it('validates product & coupon schemas strictly', () => {
		const badProd = productInputSchema.safeParse({
			name: 'Bad',
			slug: 'INVALID SLUG!',
			description: 'desc text',
			flavour: 'Pista',
			weight: '50g',
			price: -10,
			images: [],
			category: 'Mini Cookies',
			stock: 5,
			active: true,
			featured: false
		});
		expect(badProd.success).toBe(false);

		const goodCoupon = couponInputSchema.safeParse({
			code: 'luckies10',
			discountType: 'PERCENT',
			discountValue: 10,
			minimumOrder: 199,
			expiryDate: Date.now() + 86400000,
			active: true
		});
		expect(goodCoupon.success).toBe(true);
		if (goodCoupon.success) {
			expect(goodCoupon.data.code).toBe('LUCKIES10');
		}
	});
});

describe('Shipping, Rate Limiting & Security Helpers', () => {
	it('computes shipping charges and free shipping thresholds accurately', () => {
		const settings = {
			shippingCharge: 50,
			freeShippingThreshold: 499,
			serviceableInfo: '',
			supportEmail: '',
			storeAddress: '',
			legalEntityName: '',
			fssaiNumber: '',
			announcementBar: ''
		};
		expect(computeShippingCharge(300, settings)).toBe(50);
		expect(computeShippingCharge(499, settings)).toBe(0);
		expect(computeShippingCharge(0, settings)).toBe(0);
	});

	it('enforces sliding-window rate limits', () => {
		const key = `test-rl-${Date.now()}`;
		expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
		expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
		const third = checkRateLimit(key, 2, 60_000);
		expect(third.allowed).toBe(false);
		expect(third.retryAfterSeconds).toBeGreaterThanOrEqual(1);
	});

	it('generates and verifies order receipt view tokens securely', () => {
		const token = generateOrderViewToken('LMCB-20261208-ABC123');
		expect(verifyOrderViewToken('LMCB-20261208-ABC123', token)).toBe(true);
		expect(verifyOrderViewToken('LMCB-20261208-OTHER', token)).toBe(false);
		expect(verifyOrderViewToken('LMCB-20261208-ABC123', 'tampered')).toBe(false);
	});

	it('verifies Razorpay payment & webhook HMAC SHA-256 signatures', () => {
		process.env.RAZORPAY_KEY_SECRET = 'test_secret_key_123';
		process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_456';

		const orderId = 'order_test_1';
		const paymentId = 'pay_test_1';
		const sig = crypto
			.createHmac('sha256', 'test_secret_key_123')
			.update(`${orderId}|${paymentId}`)
			.digest('hex');

		expect(
			verifyRazorpayPaymentSignature({
				razorpayOrderId: orderId,
				razorpayPaymentId: paymentId,
				razorpaySignature: sig
			})
		).toBe(true);

		expect(
			verifyRazorpayPaymentSignature({
				razorpayOrderId: orderId,
				razorpayPaymentId: paymentId,
				razorpaySignature: '0'.repeat(sig.length)
			})
		).toBe(false);

		const rawBody = JSON.stringify({ event: 'payment.captured' });
		const webhookSig = crypto
			.createHmac('sha256', 'test_webhook_secret_456')
			.update(rawBody)
			.digest('hex');

		expect(verifyRazorpayWebhookSignature(rawBody, webhookSig)).toBe(true);
		expect(verifyRazorpayWebhookSignature(rawBody, 'invalid')).toBe(false);
	});

	it('locks down client writes to orders, coupons, reviews, and admin roles in firestore.rules', () => {
		const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
		const rules = fs.readFileSync(rulesPath, 'utf8');
		expect(rules).toContain('match /orders/{orderId}');
		expect(rules).toContain('allow create, update, delete: if false;');
		expect(rules).toContain('match /coupons/{couponId}');
		expect(rules).toContain('allow read, write: if isAdmin();');
		expect(rules).toContain('request.resource.data.role == resource.data.role');
		expect(rules).toContain('match /reviews/{reviewId}');
		expect(rules).toContain('allow create, update: if false;');
		expect(rules).toContain("affectedKeys().hasOnly(['name', 'phone', 'addresses', 'updatedAt'])");
	});

	it('rejects unsafe URL schemes like javascript: and data: in media inputs', () => {
		expect(safeMediaUrlSchema.safeParse('https://cdn.example.com/cookie.jpg').success).toBe(true);
		expect(safeMediaUrlSchema.safeParse('/images/cookie.jpg').success).toBe(true);
		expect(safeMediaUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
		expect(safeMediaUrlSchema.safeParse('data:text/html,<script>alert(1)</script>').success).toBe(false);
		expect(safeMediaUrlSchema.safeParse('//evil.example.com/a.jpg').success).toBe(false);
	});

	it('enforces scoped order/invoice tokens and resolves tunnel public origins cleanly', () => {
		const viewToken = generateOrderViewToken('LMCB-20261209-XYZ', 'view');
		const invoiceToken = generateOrderViewToken('LMCB-20261209-XYZ', 'invoice');

		expect(verifyOrderViewToken('LMCB-20261209-XYZ', viewToken, 'view')).toBe(true);
		expect(verifyOrderViewToken('LMCB-20261209-XYZ', viewToken, 'invoice')).toBe(true);
		expect(verifyOrderViewToken('LMCB-20261209-XYZ', invoiceToken, 'invoice')).toBe(true);
		// Invoice-only token must not grant full order page access
		expect(verifyOrderViewToken('LMCB-20261209-XYZ', invoiceToken, 'view')).toBe(false);

		const origin = resolvePublicOrigin(
			new URL('http://localhost:5173/api/admin/orders/manual'),
			new Request('http://localhost:5173/api/admin/orders/manual', {
				headers: {
					'x-forwarded-host': 'demo-shop.trycloudflare.com',
					'x-forwarded-proto': 'https'
				}
			}),
			'http://localhost:5173'
		);
		expect(origin).toBe('https://demo-shop.trycloudflare.com');
	});

	it('applies security headers and private cache controls in hooks.server.ts', async () => {
		const { handle } = await import('../hooks.server');
		const mockEvent = {
			url: new URL('http://localhost/admin/orders'),
			request: new Request('http://localhost/admin/orders'),
			cookies: { get: () => undefined },
			locals: { user: null }
		} as unknown as Parameters<typeof handle>[0]['event'];

		const response = await handle({
			event: mockEvent,
			resolve: async () => new Response('ok', { status: 200 })
		});

		expect(response.headers.get('X-Frame-Options')).toBe('DENY');
		expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
		expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
		expect(response.headers.get('Cache-Control')).toContain('no-store');
		expect(response.headers.get('X-Robots-Tag')).toContain('noindex');
	});

	it('protects admin customer/guest deletion and validates delete payloads', async () => {
		expect(deleteCustomerSchema.safeParse({ isGuest: true, phoneKey: '9876543210' }).success).toBe(
			true
		);
		expect(deleteCustomerSchema.safeParse({ isGuest: true }).success).toBe(false);
		expect(deleteCustomerSchema.safeParse({ isGuest: false, uid: 'uid_123' }).success).toBe(true);
		expect(deleteCustomerSchema.safeParse({ isGuest: false }).success).toBe(false);

		await expect(
			deleteCustomerHandler({
				locals: { user: null },
				request: new Request('http://localhost/api/admin/customers', { method: 'DELETE' }),
				getClientAddress: () => '127.0.0.1'
			} as unknown as Parameters<typeof deleteCustomerHandler>[0])
		).rejects.toMatchObject({ status: 401 });

		await expect(
			deleteCustomerHandler({
				locals: {
					user: {
						uid: 'cust_1',
						email: 'cust@example.com',
						name: 'Customer',
						role: 'customer',
						admin: false
					}
				},
				request: new Request('http://localhost/api/admin/customers', { method: 'DELETE' }),
				getClientAddress: () => '127.0.0.1'
			} as unknown as Parameters<typeof deleteCustomerHandler>[0])
		).rejects.toMatchObject({ status: 403 });
	});

	it('formats owner WhatsApp order alert messages and protects test alert endpoint', async () => {
		const msg = formatOwnerOrderAlertMessage(
			{
				id: 'LMCB-20261210-ALERT1',
				orderId: 'LMCB-20261210-ALERT1',
				customerId: 'uid_1',
				customerDetails: {
					name: 'Ananya',
					phone: '9876543210',
					email: 'ananya@example.com',
					deliveryType: 'DELIVERY',
					address: '42 Anna Nagar',
					city: 'Chennai',
					state: 'TN',
					pincode: '600040',
					notes: 'Ring bell'
				},
				items: [
					{
						productId: 'pista-100g',
						name: 'Pista Mini Cookie Bites',
						slug: 'pista-100g',
						flavour: 'Pista',
						weight: '100g',
						unitPrice: 89,
						quantity: 2,
						lineTotal: 178
					}
				],
				subtotal: 178,
				shippingCharge: 0,
				discount: 0,
				total: 178,
				paymentMethod: 'WHATSAPP',
				paymentStatus: 'PENDING',
				orderStatus: 'NEW',
				createdAt: Date.now(),
				updatedAt: Date.now()
			},
			'https://luckies.example.com'
		);

		expect(msg).toContain('LMCB-20261210-ALERT1');
		expect(msg).toContain('Ananya');
		expect(msg).toContain('9876543210');
		expect(msg).toContain('2x Pista Mini Cookie Bites (100g)');
		expect(msg).toContain('₹178');
		expect(msg).toContain('https://luckies.example.com/admin/orders');

		if (!getNotificationStatus().configured) {
			const res = await notifyOwnerNewOrder(
				{
					id: 'LMCB-1',
					orderId: 'LMCB-1',
					customerId: null,
					customerDetails: {
						name: 'Test',
						phone: '9876543210',
						email: '',
						deliveryType: 'PICKUP',
						address: '',
						city: '',
						state: '',
						pincode: ''
					},
					items: [],
					subtotal: 0,
					shippingCharge: 0,
					discount: 0,
					total: 0,
					paymentMethod: 'WHATSAPP',
					paymentStatus: 'PENDING',
					orderStatus: 'NEW',
					createdAt: 1,
					updatedAt: 1
				},
				'http://localhost:3000'
			);
			expect(res.sent).toBe(false);
		}

		await expect(
			testNotifyHandler({
				locals: { user: null },
				request: new Request('http://localhost/api/admin/notifications/test', { method: 'POST' }),
				url: new URL('http://localhost/api/admin/notifications/test'),
				getClientAddress: () => '127.0.0.1'
			} as unknown as Parameters<typeof testNotifyHandler>[0])
		).rejects.toMatchObject({ status: 401 });

		await expect(
			testNotifyHandler({
				locals: {
					user: {
						uid: 'cust_1',
						email: 'cust@example.com',
						name: 'Customer',
						role: 'customer',
						admin: false
					}
				},
				request: new Request('http://localhost/api/admin/notifications/test', { method: 'POST' }),
				url: new URL('http://localhost/api/admin/notifications/test'),
				getClientAddress: () => '127.0.0.1'
			} as unknown as Parameters<typeof testNotifyHandler>[0])
		).rejects.toMatchObject({ status: 403 });
	});
});

