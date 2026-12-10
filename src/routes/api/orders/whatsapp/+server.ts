import { json, type RequestHandler } from '@sveltejs/kit';
import { BRAND } from '#lib/config/brand';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireUser } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { createServerValidatedOrder } from '#lib/server/orders';
import { generateOrderViewToken, resolvePublicOrigin } from '#lib/server/order-token';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { notifyOwnerNewOrder } from '#lib/server/whatsapp-notify';
import { createOrderRequestSchema } from '#lib/validation/schemas';
import { formatINR } from '#lib/utils/format';

export const POST: RequestHandler = async ({ request, locals, url, getClientAddress }) => {
	const user = requireUser(locals);
	const ip = getRateLimitIp(request, getClientAddress);
	const rl = checkRateLimit(`wa-order:${user.uid}:${ip}`, 10, 60_000);
	if (!rl.allowed) {
		return json(
			{ error: 'Too many order requests. Please wait a minute and try again.' },
			{ status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
		);
	}

	if (!isFirebaseAdminConfigured()) {
		return json(
			{ error: 'Order persistence requires Firebase Admin configuration in .env.' },
			{ status: 503 }
		);
	}

	const body = await request.json().catch(() => null);
	const parsed = createOrderRequestSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Please check your delivery details.' },
			{ status: 400 }
		);
	}

	try {
		const order = await createServerValidatedOrder({
			customerId: user.uid,
			customerDetails: parsed.data.customerDetails,
			requestedItems: parsed.data.items,
			couponCode: parsed.data.couponCode,
			paymentMethod: 'WHATSAPP'
		});
		invalidateAdminDataCache('orders');

		const itemLines = order.items
			.map((i) => `• ${i.quantity} × ${i.name} (${i.weight}) — ${formatINR(i.lineTotal)}`)
			.join('\n');

		const isPickup = order.customerDetails.deliveryType === 'PICKUP';
		const summaryLines = [
			`Hello *${BRAND.name}*!`,
			`I would like to confirm my order:`,
			``,
			`*Order Ref:* ${order.orderId}`,
			`*Name:* ${order.customerDetails.name}`,
			`*Mobile:* ${order.customerDetails.phone}`,
			isPickup
				? `*Fulfilment:* Store Pickup`
				: `*Address:* ${order.customerDetails.address}, ${order.customerDetails.city}, ${order.customerDetails.state} - ${order.customerDetails.pincode}`,
			order.customerDetails.notes ? `*Notes:* ${order.customerDetails.notes}` : '',
			``,
			`*Items:*`,
			itemLines,
			``,
			`*Subtotal:* ${formatINR(order.subtotal)}`,
			order.discount > 0 ? `*Discount (${order.couponCode}):* -${formatINR(order.discount)}` : '',
			`*Delivery:* ${order.shippingCharge === 0 ? 'Free / As Applicable' : formatINR(order.shippingCharge)}`,
			`*Total Amount:* ${formatINR(order.total)}`,
			`*Payment:* WhatsApp Confirmation (Pending)`
		].filter((line) => line !== '');

		const whatsappUrl = `${BRAND.whatsappUrl}?text=${encodeURIComponent(summaryLines.join('\n'))}`;
		const viewToken = generateOrderViewToken(order.orderId);
		const origin = resolvePublicOrigin(url, request, PUBLIC_SITE_URL || '');

		// Non-blocking server-side alert to owner's WhatsApp
		void notifyOwnerNewOrder(order, origin).catch(() => {});

		return json(
			{
				orderId: order.orderId,
				viewToken,
				whatsappUrl,
				order
			},
			{ status: 201 }
		);
	} catch (err) {
		return json(
			{ error: err instanceof Error ? err.message : 'Unable to create order' },
			{ status: 400 }
		);
	}
};

