import { error, type RequestHandler } from '@sveltejs/kit';
import { getAdminDb, getAdminStorage, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { getStoreSettings } from '#lib/server/catalogue';
import { buildInvoicePdfBuffer, generateInvoiceNumber } from '#lib/server/invoices';
import { verifyOrderViewToken } from '#lib/server/order-token';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import type { Order } from '#lib/types';

export const GET: RequestHandler = async ({ params, url, locals, request, getClientAddress }) => {
	const ip = getRateLimitIp(request, getClientAddress);
	const rl = checkRateLimit(`invoice-dl:${ip}`, 40, 60_000);
	if (!rl.allowed) {
		throw error(429, 'Too many invoice requests. Please wait a moment.');
	}

	if (!isFirebaseAdminConfigured()) {
		throw error(503, 'Database is not configured.');
	}

	const orderId = params.orderId;
	if (!orderId) {
		throw error(400, 'Missing order ID');
	}

	const db = getAdminDb();
	const snap = await db.collection('orders').doc(orderId).get();
	if (!snap.exists) {
		throw error(404, 'Order not found');
	}

	const order = snap.data() as Order;
	const token = url.searchParams.get('token');
	const isAdmin = Boolean(locals.user?.admin);
	const isOwner = Boolean(locals.user && order.customerId && locals.user.uid === order.customerId);
	const hasToken = verifyOrderViewToken(order.orderId, token, 'invoice');

	if (!isAdmin && !isOwner && !hasToken) {
		throw error(403, 'Unauthorized invoice access');
	}

	const invoiceNumber = order.invoiceNumber || generateInvoiceNumber(order.createdAt);
	const disposition = url.searchParams.get('download') === '1' ? 'attachment' : 'inline';
	const safeInvoiceNo = invoiceNumber.replace(/[^A-Za-z0-9._-]/g, '-');
	const filename = `Luckies-Invoice-${safeInvoiceNo}.pdf`;

	const pdfHeaders = {
		'Content-Type': 'application/pdf',
		'Content-Disposition': `${disposition}; filename="${filename}"`,
		'Cache-Control': 'private, no-store',
		'Content-Security-Policy': "default-src 'none'; sandbox",
		'X-Robots-Tag': 'noindex, nofollow'
	};

	// Try serving stored PDF from Firebase Storage first if available
	if (order.invoiceStoragePath) {
		try {
			const bucket = getAdminStorage().bucket();
			const file = bucket.file(order.invoiceStoragePath);
			const [exists] = await file.exists();
			if (exists) {
				const [buffer] = await file.download();
				return new Response(new Uint8Array(buffer), { headers: pdfHeaders });
			}
		} catch {
			// Fall back to fresh deterministic PDF build from Firestore order data
		}
	}

	const settings = await getStoreSettings();
	const pdfBytes = await buildInvoicePdfBuffer(
		{ ...order, invoiceNumber, invoiceDate: order.invoiceDate || order.createdAt },
		settings
	);

	return new Response(Buffer.from(pdfBytes), { headers: pdfHeaders });
};
