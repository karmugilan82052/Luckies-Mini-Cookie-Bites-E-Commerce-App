import { json, type RequestHandler } from '@sveltejs/kit';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { generateAndStoreInvoice } from '#lib/server/invoices';
import { generateOrderViewToken, resolvePublicOrigin } from '#lib/server/order-token';
import type { Order } from '#lib/types';

export const POST: RequestHandler = async ({ params, locals, url, request }) => {
	const adminUser = requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const orderId = params.orderId;
	if (!orderId) {
		return json({ error: 'Missing order ID' }, { status: 400 });
	}

	const db = getAdminDb();
	const snap = await db.collection('orders').doc(orderId).get();
	if (!snap.exists) {
		return json({ error: 'Order not found' }, { status: 404 });
	}

	const order = snap.data() as Order;
	const { metadata } = await generateAndStoreInvoice(order, adminUser.email || adminUser.uid);
	invalidateAdminDataCache('orders');

	const token = generateOrderViewToken(order.orderId, 'invoice');
	const origin = resolvePublicOrigin(url, request, PUBLIC_SITE_URL || '');
	const invoiceDownloadUrl = `${origin}/api/invoices/${order.orderId}?token=${encodeURIComponent(token)}`;

	return json({
		ok: true,
		invoiceNumber: metadata.invoiceNumber,
		storageUploaded: metadata.storageUploaded,
		invoiceDownloadUrl
	});
};
