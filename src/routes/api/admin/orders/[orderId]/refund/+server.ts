import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { restoreOrderStock } from '#lib/server/orders';
import { getRazorpayClient, isRazorpayConfigured } from '#lib/server/razorpay';
import type { Order } from '#lib/types';

const refundBodySchema = z.object({
	amount: z.number().finite().positive().optional(),
	reason: z.string().trim().max(250).optional()
});

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const adminUser = requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const orderId = params.orderId;
	if (!orderId) {
		return json({ error: 'Missing order ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => ({}));
	const parsed = refundBodySchema.safeParse(body);
	if (!parsed.success) {
		return json({ error: 'Invalid refund request' }, { status: 400 });
	}

	const db = getAdminDb();
	const orderRef = db.collection('orders').doc(orderId);
	const snap = await orderRef.get();
	if (!snap.exists) {
		return json({ error: 'Order not found' }, { status: 404 });
	}

	const order = snap.data() as Order;
	if (order.paymentStatus !== 'PAID') {
		return json({ error: 'Only paid orders can be refunded.' }, { status: 400 });
	}

	if (order.paymentMethod === 'RAZORPAY') {
		if (!isRazorpayConfigured() || !order.razorpayPaymentId) {
			return json(
				{ error: 'Razorpay payment ID or credentials missing for refund.' },
				{ status: 400 }
			);
		}

		const razorpay = getRazorpayClient();
		const refundAmountINR = parsed.data.amount ? Math.min(parsed.data.amount, order.total) : order.total;
		const refundPaise = Math.round(refundAmountINR * 100);

		const refund = await razorpay.payments.refund(order.razorpayPaymentId, {
			amount: refundPaise,
			notes: {
				orderId: order.orderId,
				reason: parsed.data.reason || 'Admin initiated refund'
			}
		});

		const now = Date.now();
		await orderRef.update({
			orderStatus: 'REFUND',
			paymentStatus: 'REFUNDED',
			refundId: refund.id,
			refundAmount: refundAmountINR,
			statusHistory: [
				...(order.statusHistory ?? []),
				{
					status: 'REFUND',
					note: `Razorpay refund ${refund.id} issued (${parsed.data.reason || 'Admin refund'})`,
					updatedAt: now,
					updatedBy: adminUser.email || adminUser.uid
				}
			],
			updatedAt: now
		});

		await restoreOrderStock(orderId);
		invalidateAdminDataCache();
		return json({ ok: true, refundId: refund.id });
	}

	// Manual refund recording for WhatsApp / offline verified orders
	const now = Date.now();
	await orderRef.update({
		orderStatus: 'REFUND',
		paymentStatus: 'REFUNDED',
		refundAmount: parsed.data.amount ?? order.total,
		statusHistory: [
			...(order.statusHistory ?? []),
			{
				status: 'REFUND',
				note: parsed.data.reason || 'Manual refund recorded by admin',
				updatedAt: now,
				updatedBy: adminUser.email || adminUser.uid
			}
		],
		updatedAt: now
	});
	await restoreOrderStock(orderId);
	invalidateAdminDataCache();
	return json({ ok: true });
};

