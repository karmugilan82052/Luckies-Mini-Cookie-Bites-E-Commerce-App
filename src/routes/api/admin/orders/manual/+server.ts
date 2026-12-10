import { json, type RequestHandler } from '@sveltejs/kit';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { generateAndStoreInvoice } from '#lib/server/invoices';
import { createManualAdminOrder } from '#lib/server/orders';
import { generateOrderViewToken, resolvePublicOrigin } from '#lib/server/order-token';
import { manualOrderCreateSchema } from '#lib/validation/schemas';
import { BRAND } from '#lib/config/brand';
import { formatINR } from '#lib/utils/format';

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const adminUser = requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin is not configured.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = manualOrderCreateSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid manual order payload' },
			{ status: 400 }
		);
	}

	try {
		const order = await createManualAdminOrder({
			adminEmail: adminUser.email || adminUser.uid,
			customerId: parsed.data.customerId || null,
			customerDetails: {
				...parsed.data.customerDetails,
				email: parsed.data.customerDetails.email || ''
			},
			requestedItems: parsed.data.items,
			discount: parsed.data.discount,
			shippingCharge: parsed.data.shippingCharge,
			paymentMethod: parsed.data.paymentMethod,
			paymentStatus: parsed.data.paymentStatus,
			amountPaid: parsed.data.amountPaid,
			orderStatus: parsed.data.orderStatus,
			note: parsed.data.note
		});

		const { metadata } = await generateAndStoreInvoice(
			order,
			adminUser.email || adminUser.uid
		);
		invalidateAdminDataCache();

		const viewToken = generateOrderViewToken(order.orderId, 'invoice');
		const origin = resolvePublicOrigin(url, request, PUBLIC_SITE_URL || '');
		const invoiceDownloadUrl = `${origin}/api/invoices/${order.orderId}?token=${encodeURIComponent(viewToken)}`;

		const digits = order.customerDetails.phone.replace(/\D/g, '').slice(-10);
		const itemLines = order.items
			.map((i) => `• ${i.quantity} × ${i.name} (${i.weight}) — ${formatINR(i.lineTotal)}`)
			.join('\n');

		const msgLines = [
			`Hello *${order.customerDetails.name}*,`,
			`Thank you for ordering from *${BRAND.name}*!`,
			``,
			`*Order ID:* ${order.orderId}`,
			`*Invoice No:* ${metadata.invoiceNumber}`,
			`*Status:* ${order.orderStatus}`,
			`*Payment:* ${order.paymentMethod} (${order.paymentStatus})`,
			``,
			`*Items:*`,
			itemLines,
			``,
			order.discount > 0 ? `*Discount:* -${formatINR(order.discount)}` : '',
			order.shippingCharge > 0 ? `*Delivery:* ${formatINR(order.shippingCharge)}` : '',
			`*Grand Total:* ${formatINR(order.total)}`,
			``,
			`*Download PDF Invoice:* ${invoiceDownloadUrl}`
		].filter((l) => l !== '');

		const whatsappInvoiceUrl = `https://wa.me/91${digits}?text=${encodeURIComponent(msgLines.join('\n'))}`;

		return json(
			{
				order: {
					...order,
					invoiceNumber: metadata.invoiceNumber,
					invoiceDate: metadata.invoiceDate,
					invoiceStoragePath: metadata.storagePath
				},
				invoiceNumber: metadata.invoiceNumber,
				storageUploaded: metadata.storageUploaded,
				invoiceDownloadUrl,
				whatsappInvoiceUrl
			},
			{ status: 201 }
		);
	} catch (err) {
		return json(
			{ error: err instanceof Error ? err.message : 'Unable to create manual order' },
			{ status: 400 }
		);
	}
};
