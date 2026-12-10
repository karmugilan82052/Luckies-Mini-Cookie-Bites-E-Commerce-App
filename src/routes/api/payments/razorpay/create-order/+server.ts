import { json, type RequestHandler } from '@sveltejs/kit';
import { PUBLIC_RAZORPAY_KEY_ID } from '$app/env/public';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireUser } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { createServerValidatedOrder, restoreOrderStock } from '#lib/server/orders';
import { generateOrderViewToken } from '#lib/server/order-token';
import { getRazorpayClient, isRazorpayConfigured } from '#lib/server/razorpay';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { createOrderRequestSchema } from '#lib/validation/schemas';

export const POST: RequestHandler = async ({ request, locals, getClientAddress }) => {
	const user = requireUser(locals);
	const ip = getRateLimitIp(request, getClientAddress);
	const rl = checkRateLimit(`rzp-create:${user.uid}:${ip}`, 10, 60_000);
	if (!rl.allowed) {
		return json(
			{ error: 'Too many checkout attempts. Please wait a moment.' },
			{ status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
		);
	}

	if (!isFirebaseAdminConfigured() || !isRazorpayConfigured()) {
		return json(
			{ error: 'Online payments require Firebase Admin and Razorpay keys in .env.' },
			{ status: 503 }
		);
	}

	const body = await request.json().catch(() => null);
	const parsed = createOrderRequestSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid checkout information' },
			{ status: 400 }
		);
	}

	let createdOrderId = '';
	try {
		const order = await createServerValidatedOrder({
			customerId: user.uid,
			customerDetails: parsed.data.customerDetails,
			requestedItems: parsed.data.items,
			couponCode: parsed.data.couponCode,
			paymentMethod: 'RAZORPAY'
		});
		createdOrderId = order.orderId;

		const razorpay = getRazorpayClient();
		const amountPaise = Math.round(order.total * 100);
		if (amountPaise < 100) {
			throw new Error('Minimum online payment amount is ₹1.');
		}

		const rzpOrder = await razorpay.orders.create({
			amount: amountPaise,
			currency: 'INR',
			receipt: order.orderId,
			notes: {
				orderId: order.orderId,
				customerEmail: order.customerDetails.email,
				customerPhone: order.customerDetails.phone
			}
		});

		const db = getAdminDb();
		await db.collection('orders').doc(order.orderId).update({
			razorpayOrderId: rzpOrder.id,
			updatedAt: Date.now()
		});
		invalidateAdminDataCache('orders');

		return json(
			{
				orderId: order.orderId,
				viewToken: generateOrderViewToken(order.orderId),
				razorpayOrderId: rzpOrder.id,
				amount: amountPaise,
				currency: 'INR',
				keyId: PUBLIC_RAZORPAY_KEY_ID || '',
				order
			},
			{ status: 201 }
		);
	} catch (err) {
		if (createdOrderId) {
			await restoreOrderStock(createdOrderId).catch(() => {});
		}
		return json(
			{ error: err instanceof Error ? err.message : 'Unable to initiate Razorpay order' },
			{ status: 400 }
		);
	}
};

