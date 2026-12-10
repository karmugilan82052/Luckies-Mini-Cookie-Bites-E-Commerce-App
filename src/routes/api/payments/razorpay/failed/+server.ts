import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { restoreOrderStock } from '#lib/server/orders';
import { verifyOrderViewToken } from '#lib/server/order-token';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import type { Order } from '#lib/types';

const failedSchema = z.object({
	orderId: z.string().trim().min(4).max(60),
	viewToken: z.string().trim().min(10).max(100),
	reason: z.string().trim().max(300).optional()
});

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const ip = getRateLimitIp(request, getClientAddress);
	const rl = checkRateLimit(`rzp-failed:${ip}`, 20, 60_000);
	if (!rl.allowed) {
		return json({ error: 'Too many requests' }, { status: 429 });
	}

	if (!isFirebaseAdminConfigured()) {
		return json({ ok: false }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = failedSchema.safeParse(body);
	if (!parsed.success || !verifyOrderViewToken(parsed.data.orderId, parsed.data.viewToken)) {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const db = getAdminDb();
	const orderRef = db.collection('orders').doc(parsed.data.orderId);
	const snap = await orderRef.get();
	if (!snap.exists) {
		return json({ error: 'Order not found' }, { status: 404 });
	}

	const order = snap.data() as Order;
	// Never downgrade a PAID or non-Razorpay order
	if (order.paymentMethod !== 'RAZORPAY' || order.paymentStatus !== 'PENDING') {
		return json({ ok: true });
	}

	const now = Date.now();
	await orderRef.update({
		paymentStatus: 'FAILED',
		orderStatus: 'CANCELLED',
		statusHistory: [
			...(order.statusHistory ?? []),
			{
				status: 'CANCELLED',
				note: parsed.data.reason || 'Razorpay payment failed or cancelled',
				updatedAt: now
			}
		],
		updatedAt: now
	});

	await restoreOrderStock(order.orderId);
	invalidateAdminDataCache('orders');
	return json({ ok: true });
};
