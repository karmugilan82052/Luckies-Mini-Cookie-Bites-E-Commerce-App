import { json, type RequestHandler } from '@sveltejs/kit';
import {
	getAdminDb,
	getAdminStorage,
	isFirebaseAdminConfigured
} from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { generateAndStoreInvoice } from '#lib/server/invoices';
import { restoreOrderStock } from '#lib/server/orders';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { orderStatusUpdateSchema } from '#lib/validation/schemas';
import type { Order } from '#lib/types';

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const adminUser = requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const orderId = params.orderId;
	if (!orderId) {
		return json({ error: 'Missing order ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => null);
	const parsed = orderStatusUpdateSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid order status update' },
			{ status: 400 }
		);
	}

	const db = getAdminDb();
	const ref = db.collection('orders').doc(orderId);
	const snap = await ref.get();
	if (!snap.exists) {
		return json({ error: 'Order not found' }, { status: 404 });
	}

	const order = snap.data() as Order;
	const now = Date.now();
	const changes: string[] = [];

	if (parsed.data.orderStatus !== order.orderStatus) {
		changes.push(`status ${order.orderStatus} → ${parsed.data.orderStatus}`);
	}

	// Recompute totals strictly on the server from stored unit prices if discount/shipping changed
	const subtotal = order.items.reduce((s, item) => s + Number(item.lineTotal || 0), 0);
	const nextDiscount =
		parsed.data.discount !== undefined
			? Math.min(subtotal, Math.max(0, Math.round(parsed.data.discount * 100) / 100))
			: order.discount;
	const nextShipping =
		parsed.data.shippingCharge !== undefined
			? Math.max(0, Math.round(parsed.data.shippingCharge * 100) / 100)
			: order.shippingCharge;
	const nextTotal = Math.round(Math.max(0, subtotal - nextDiscount + nextShipping) * 100) / 100;

	if (nextDiscount !== order.discount) changes.push(`discount ₹${order.discount} → ₹${nextDiscount}`);
	if (nextShipping !== order.shippingCharge) changes.push(`delivery ₹${order.shippingCharge} → ₹${nextShipping}`);

	const nextPaymentStatus = parsed.data.paymentStatus ?? order.paymentStatus;
	if (nextPaymentStatus !== order.paymentStatus) {
		changes.push(`payment ${order.paymentStatus} → ${nextPaymentStatus}`);
	}

	let nextAmountPaid = order.amountPaid ?? 0;
	if (nextPaymentStatus === 'PAID') {
		nextAmountPaid = nextTotal;
	} else if (nextPaymentStatus === 'PENDING' || nextPaymentStatus === 'FAILED') {
		nextAmountPaid = 0;
	} else if (nextPaymentStatus === 'PARTIALLY_PAID' && parsed.data.amountPaid !== undefined) {
		nextAmountPaid = Math.min(nextTotal, Math.max(0, parsed.data.amountPaid));
	}

	const auditSummary =
		parsed.data.note?.trim() ||
		(changes.length > 0 ? changes.join('; ') : `Updated by ${adminUser.email || adminUser.uid}`);

	const updateFields: Record<string, unknown> = {
		orderStatus: parsed.data.orderStatus,
		paymentStatus: nextPaymentStatus,
		amountPaid: nextAmountPaid,
		discount: nextDiscount,
		shippingCharge: nextShipping,
		total: nextTotal,
		updatedAt: now,
		statusHistory: [
			...(order.statusHistory ?? []),
			{
				status: parsed.data.orderStatus,
				note: auditSummary,
				updatedAt: now,
				updatedBy: adminUser.email || adminUser.uid
			}
		]
	};

	if (parsed.data.paymentMethod) {
		updateFields.paymentMethod = parsed.data.paymentMethod;
	}

	if (parsed.data.customerDetails) {
		updateFields.customerDetails = parsed.data.customerDetails;
	}

	await ref.update(updateFields);

	if (parsed.data.orderStatus === 'CANCELLED') {
		await restoreOrderStock(orderId);
	}
	invalidateAdminDataCache();

	const updatedSnap = await ref.get();
	const updatedOrder = updatedSnap.data() as Order;

	// Refresh stored invoice PDF if financials or customer details changed
	if (
		nextDiscount !== order.discount ||
		nextShipping !== order.shippingCharge ||
		nextPaymentStatus !== order.paymentStatus ||
		parsed.data.customerDetails
	) {
		await generateAndStoreInvoice(updatedOrder, adminUser.email || adminUser.uid).catch(() => {});
	}

	return json({ order: updatedOrder });
};

export const DELETE: RequestHandler = async ({ params, request, locals, getClientAddress }) => {
	const adminUser = requireAdmin(locals);
	const rl = checkRateLimit(
		`admin-del-order:${adminUser.uid}:${getRateLimitIp(request, getClientAddress)}`,
		30,
		60_000
	);
	if (!rl.allowed) {
		return json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 });
	}

	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const orderId = params.orderId;
	if (!orderId) {
		return json({ error: 'Missing order ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => ({}));
	const wantRestoreStock = typeof body?.restoreStock === 'boolean' ? body.restoreStock : true;

	try {
		const db = getAdminDb();
		const orderRef = db.collection('orders').doc(orderId);
		const snap = await orderRef.get();
		if (!snap.exists) {
			return json({ error: 'Order not found' }, { status: 404 });
		}

		const order = snap.data() as Order & { stockRestored?: boolean };

		if (
			wantRestoreStock &&
			!order.stockRestored &&
			order.orderStatus !== 'CANCELLED' &&
			order.orderStatus !== 'REFUND'
		) {
			await restoreOrderStock(orderId);
		}

		const batch = db.batch();
		batch.delete(orderRef);
		if (order.invoiceNumber && !order.invoiceNumber.includes('/')) {
			batch.delete(db.collection('invoices').doc(order.invoiceNumber));
		}
		await batch.commit();

		if (order.invoiceStoragePath) {
			try {
				await getAdminStorage()
					.bucket()
					.file(order.invoiceStoragePath)
					.delete({ ignoreNotFound: true });
			} catch {
				// Storage may be disabled on Spark plan
			}
		}

		invalidateAdminDataCache();
		return json({ ok: true, orderId });
	} catch (err) {
		console.error(`Failed to delete order ${orderId}:`, err);
		return json(
			{ error: err instanceof Error ? err.message : 'Could not delete order' },
			{ status: 500 }
		);
	}
};
