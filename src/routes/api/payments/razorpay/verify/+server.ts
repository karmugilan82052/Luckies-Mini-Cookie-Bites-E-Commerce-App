import { json, type RequestHandler } from '@sveltejs/kit';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { z } from 'zod';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { generateOrderViewToken, resolvePublicOrigin } from '#lib/server/order-token';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { verifyRazorpayPaymentSignature } from '#lib/server/razorpay';
import { notifyOwnerNewOrder } from '#lib/server/whatsapp-notify';
import type { Order } from '#lib/types';

const verifySchema = z.object({
	orderId: z.string().trim().min(4).max(60),
	razorpay_order_id: z.string().trim().min(4).max(100),
	razorpay_payment_id: z.string().trim().min(4).max(100),
	razorpay_signature: z.string().trim().min(10).max(200)
});

export const POST: RequestHandler = async ({ request, url, getClientAddress }) => {
	const ip = getRateLimitIp(request, getClientAddress);
	const rl = checkRateLimit(`rzp-verify:${ip}`, 20, 60_000);
	if (!rl.allowed) {
		return json({ error: 'Too many verification requests' }, { status: 429 });
	}

	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Server configuration incomplete' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = verifySchema.safeParse(body);
	if (!parsed.success) {
		return json({ error: 'Invalid payment verification payload' }, { status: 400 });
	}

	const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;

	const isValid = verifyRazorpayPaymentSignature({
		razorpayOrderId: razorpay_order_id,
		razorpayPaymentId: razorpay_payment_id,
		razorpaySignature: razorpay_signature
	});

	if (!isValid) {
		return json({ error: 'Payment signature verification failed' }, { status: 400 });
	}

	const db = getAdminDb();
	const orderRef = db.collection('orders').doc(orderId);

	let notifiedOrder: Order | null = null;

	try {
		await db.runTransaction(async (tx) => {
			const snap = await tx.get(orderRef);
			if (!snap.exists) {
				throw new Error('Order not found');
			}

			const order = snap.data() as Order;
			if (order.paymentMethod !== 'RAZORPAY') {
				throw new Error('Order does not use Razorpay payment');
			}
			if (order.razorpayOrderId !== razorpay_order_id) {
				throw new Error('Razorpay order mismatch');
			}

			// Duplicate payment prevention (idempotent)
			if (order.paymentStatus === 'PAID') {
				if (order.razorpayPaymentId && order.razorpayPaymentId !== razorpay_payment_id) {
					throw new Error('Order is already paid with a different payment ID');
				}
				return;
			}

			const now = Date.now();
			const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
			const nextStatus = order.orderStatus === 'NEW' ? 'CONFIRMED' : order.orderStatus;

			tx.update(orderRef, {
				paymentStatus: 'PAID',
				amountPaid: order.total,
				orderStatus: nextStatus,
				razorpayPaymentId: razorpay_payment_id,
				razorpaySignature: razorpay_signature,
				statusHistory: [
					...history,
					{
						status: nextStatus,
						note: `Razorpay payment verified (${razorpay_payment_id})`,
						updatedAt: now
					}
				],
				updatedAt: now
			});

			notifiedOrder = {
				...order,
				paymentStatus: 'PAID',
				amountPaid: order.total,
				orderStatus: nextStatus
			};
		});
		invalidateAdminDataCache('orders');

		if (notifiedOrder) {
			const origin = resolvePublicOrigin(url, request, PUBLIC_SITE_URL || '');
			void notifyOwnerNewOrder(notifiedOrder, origin).catch(() => {});
		}

		return json({
			verified: true,
			orderId,
			viewToken: generateOrderViewToken(orderId)
		});
	} catch (err) {
		return json(
			{ error: err instanceof Error ? err.message : 'Unable to finalize payment' },
			{ status: 400 }
		);
	}
};
