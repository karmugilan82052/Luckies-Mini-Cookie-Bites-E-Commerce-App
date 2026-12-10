import crypto from 'node:crypto';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { restoreOrderStock } from '#lib/server/orders';
import { resolvePublicOrigin } from '#lib/server/order-token';
import { verifyRazorpayWebhookSignature } from '#lib/server/razorpay';
import { notifyOwnerNewOrder } from '#lib/server/whatsapp-notify';
import type { Order } from '#lib/types';

export const POST: RequestHandler = async ({ request, url }) => {
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured' }, { status: 503 });
	}

	const rawBody = await request.text();
	const signature = request.headers.get('x-razorpay-signature') ?? '';

	if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
		return json({ error: 'Invalid webhook signature' }, { status: 401 });
	}

	let payload: Record<string, unknown>;
	try {
		payload = JSON.parse(rawBody);
	} catch {
		return json({ error: 'Invalid JSON payload' }, { status: 400 });
	}

	const eventName = String(payload.event ?? '');
	const bodyHash = crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 32);
	const rawHeaderEventId = request.headers.get('x-razorpay-event-id')?.trim();
	const eventId = (rawHeaderEventId || `${eventName}:${bodyHash}`).replace(/[/\\]/g, '_');

	const db = getAdminDb();
	const eventRef = db.collection('webhook_events').doc(eventId);

	const paymentEntity = (
		(payload.payload as Record<string, Record<string, Record<string, unknown>>> | undefined)
			?.payment?.entity ?? {}
	) as Record<string, unknown>;
	const refundEntity = (
		(payload.payload as Record<string, Record<string, Record<string, unknown>>> | undefined)
			?.refund?.entity ?? {}
	) as Record<string, unknown>;

	const razorpayOrderId = String(paymentEntity.order_id ?? '');
	const razorpayPaymentId = String(paymentEntity.id ?? refundEntity.payment_id ?? '');

	let targetOrderRef: FirebaseFirestore.DocumentReference | null = null;
	if (razorpayOrderId || razorpayPaymentId) {
		const orderSnap = razorpayOrderId
			? await db
					.collection('orders')
					.where('razorpayOrderId', '==', razorpayOrderId)
					.limit(1)
					.get()
			: await db
					.collection('orders')
					.where('razorpayPaymentId', '==', razorpayPaymentId)
					.limit(1)
					.get();

		if (!orderSnap.empty) {
			targetOrderRef = orderSnap.docs[0].ref;
		}
	}

	let duplicate = false;
	let shouldRestoreStockOrderId: string | null = null;
	let amountMismatch = false;
	let newlyPaidOrder: Order | null = null;

	await db.runTransaction(async (tx) => {
		const existingEvent = await tx.get(eventRef);
		if (existingEvent.exists) {
			duplicate = true;
			return;
		}

		if (targetOrderRef) {
			const orderSnap = await tx.get(targetOrderRef);
			if (orderSnap.exists) {
				const order = orderSnap.data() as Order;
				const now = Date.now();
				const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];

				if (eventName === 'payment.captured' || eventName === 'order.paid') {
					const expectedPaise = Math.round(order.total * 100);
					const paidPaise = Number(paymentEntity.amount ?? 0);
					const currency = String(paymentEntity.currency ?? 'INR').toUpperCase();

					if (paidPaise !== expectedPaise || currency !== 'INR') {
						amountMismatch = true;
						tx.update(targetOrderRef, {
							statusHistory: [
								...history,
								{
									status: order.orderStatus,
									note: `Webhook payment flagged for amount/currency mismatch (got ${paidPaise} ${currency}, expected ${expectedPaise} INR)`,
									updatedAt: now
								}
							],
							updatedAt: now
						});
					} else if (order.paymentStatus !== 'PAID') {
						const nextStatus = order.orderStatus === 'NEW' ? 'CONFIRMED' : order.orderStatus;
						tx.update(targetOrderRef, {
							paymentStatus: 'PAID',
							amountPaid: order.total,
							orderStatus: nextStatus,
							razorpayPaymentId,
							statusHistory: [
								...history,
								{
									status: nextStatus,
									note: `Webhook confirmed payment (${razorpayPaymentId})`,
									updatedAt: now
								}
							],
							updatedAt: now
						});
						newlyPaidOrder = {
							...order,
							paymentStatus: 'PAID',
							amountPaid: order.total,
							orderStatus: nextStatus
						};
					}
				} else if (eventName === 'payment.failed') {
					if (order.paymentStatus === 'PENDING') {
						tx.update(targetOrderRef, {
							paymentStatus: 'FAILED',
							orderStatus: 'CANCELLED',
							statusHistory: [
								...history,
								{
									status: 'CANCELLED',
									note: 'Webhook recorded failed payment',
									updatedAt: now
								}
							],
							updatedAt: now
						});
						shouldRestoreStockOrderId = order.orderId;
					}
				} else if (eventName === 'refund.processed' || eventName === 'refund.created') {
					const refundStatus = eventName === 'refund.processed' ? 'REFUNDED' : 'REFUND_PENDING';
					tx.update(targetOrderRef, {
						paymentStatus: refundStatus,
						orderStatus: 'REFUND',
						refundId: String(refundEntity.id ?? order.refundId ?? ''),
						refundAmount: Number(refundEntity.amount ?? 0) / 100 || order.total,
						statusHistory: [
							...history,
							{
								status: 'REFUND',
								note: `Webhook refund update: ${refundStatus}`,
								updatedAt: now
							}
						],
						updatedAt: now
					});
				}
			}
		}

		tx.set(eventRef, {
			eventId,
			eventName,
			amountMismatch,
			processedAt: Date.now()
		});
	});

	if (duplicate) {
		return json({ ok: true, duplicate: true });
	}

	if (shouldRestoreStockOrderId) {
		await restoreOrderStock(shouldRestoreStockOrderId);
	}
	if (newlyPaidOrder) {
		const origin = resolvePublicOrigin(url, request, PUBLIC_SITE_URL || '');
		void notifyOwnerNewOrder(newlyPaidOrder, origin).catch(() => {});
	}
	invalidateAdminDataCache('orders');

	return json({ ok: true });
};
