import {
	ADMIN_WHATSAPP_NUMBER,
	CALLMEBOT_WHATSAPP_APIKEY,
	ORDER_NOTIFY_WEBHOOK_URL,
	WHATSAPP_CLOUD_ACCESS_TOKEN,
	WHATSAPP_CLOUD_PHONE_NUMBER_ID,
	WHATSAPP_CLOUD_TEMPLATE_NAME
} from '$app/env/private';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { BRAND } from '#lib/config/brand';
import type { Order } from '#lib/types';
import { formatINR } from '#lib/utils/format';

export type NotificationChannel = 'whatsapp_cloud' | 'callmebot' | 'webhook' | 'none';

export interface NotificationConfigStatus {
	configured: boolean;
	channel: NotificationChannel;
	targetPhone: string;
}

export interface NotificationDispatchResult {
	sent: boolean;
	channel: NotificationChannel;
	reason?: string;
}

function normalizePhoneDigits(raw: string): string {
	const digits = raw.replace(/\D/g, '');
	if (!digits) return BRAND.whatsappNumber;
	return digits.length === 10 ? `91${digits}` : digits;
}

function getEnvConfig() {
	const targetPhone = normalizePhoneDigits(
		process.env.ADMIN_WHATSAPP_NUMBER || ADMIN_WHATSAPP_NUMBER || BRAND.whatsappNumber
	);
	const cloudToken = (process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim();
	const cloudPhoneId = (
		process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID ||
		WHATSAPP_CLOUD_PHONE_NUMBER_ID ||
		''
	).trim();
	const cloudTemplate = (
		process.env.WHATSAPP_CLOUD_TEMPLATE_NAME ||
		WHATSAPP_CLOUD_TEMPLATE_NAME ||
		''
	).trim();
	const callmebotKey = (process.env.CALLMEBOT_WHATSAPP_APIKEY || CALLMEBOT_WHATSAPP_APIKEY || '').trim();
	const webhookUrl = (process.env.ORDER_NOTIFY_WEBHOOK_URL || ORDER_NOTIFY_WEBHOOK_URL || '').trim();

	return {
		targetPhone,
		cloudToken,
		cloudPhoneId,
		cloudTemplate,
		callmebotKey,
		webhookUrl
	};
}

export function getNotificationStatus(): NotificationConfigStatus {
	const cfg = getEnvConfig();
	if (cfg.cloudToken && cfg.cloudPhoneId) {
		return { configured: true, channel: 'whatsapp_cloud', targetPhone: cfg.targetPhone };
	}
	if (cfg.callmebotKey) {
		return { configured: true, channel: 'callmebot', targetPhone: cfg.targetPhone };
	}
	if (cfg.webhookUrl && /^https:\/\//i.test(cfg.webhookUrl)) {
		return { configured: true, channel: 'webhook', targetPhone: cfg.targetPhone };
	}
	return { configured: false, channel: 'none', targetPhone: cfg.targetPhone };
}

export function formatOwnerOrderAlertMessage(order: Order, origin?: string): string {
	const itemLines = order.items
		.map((i) => `• ${i.quantity}x ${i.name} (${i.weight}) - ${formatINR(i.lineTotal)}`)
		.join('\n');

	const fulfilment =
		order.customerDetails.deliveryType === 'PICKUP'
			? 'Store Pickup'
			: `${order.customerDetails.address}, ${order.customerDetails.city} - ${order.customerDetails.pincode}`;

	const adminUrl = origin ? `${origin.replace(/\/$/, '')}/admin/orders` : '';

	return [
		`*New ${BRAND.shortName} Website Order!*`,
		`Order ID: *${order.orderId}*`,
		`Payment: ${order.paymentMethod} (${order.paymentStatus})`,
		`Total: *${formatINR(order.total)}*`,
		``,
		`*Customer:* ${order.customerDetails.name}`,
		`*Phone:* ${order.customerDetails.phone}`,
		`*Fulfilment:* ${fulfilment}`,
		order.customerDetails.notes ? `*Notes:* ${order.customerDetails.notes}` : '',
		``,
		`*Items:*`,
		itemLines,
		adminUrl ? `\nManage Order: ${adminUrl}` : ''
	]
		.filter((l) => l !== '')
		.join('\n');
}

async function dispatchTextMessage(
	messageText: string,
	metadata?: Record<string, unknown>
): Promise<NotificationDispatchResult> {
	const cfg = getEnvConfig();
	const status = getNotificationStatus();

	if (!status.configured) {
		return { sent: false, channel: 'none', reason: 'not_configured' };
	}

	try {
		if (status.channel === 'whatsapp_cloud') {
			const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.cloudPhoneId)}/messages`;
			const payload = cfg.cloudTemplate
				? {
						messaging_product: 'whatsapp',
						to: cfg.targetPhone,
						type: 'template',
						template: {
							name: cfg.cloudTemplate,
							language: { code: 'en' }
						}
					}
				: {
						messaging_product: 'whatsapp',
						to: cfg.targetPhone,
						type: 'text',
						text: { body: messageText }
					};

			const res = await fetch(endpoint, {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${cfg.cloudToken}`,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(payload),
				signal: AbortSignal.timeout(5000)
			});

			if (!res.ok) {
				const errText = await res.text().catch(() => '');
				return {
					sent: false,
					channel: 'whatsapp_cloud',
					reason: `HTTP ${res.status}: ${errText.slice(0, 160)}`
				};
			}
			return { sent: true, channel: 'whatsapp_cloud' };
		}

		if (status.channel === 'callmebot') {
			const url = new URL('https://api.callmebot.com/whatsapp.php');
			url.searchParams.set('phone', cfg.targetPhone);
			url.searchParams.set('text', messageText);
			url.searchParams.set('apikey', cfg.callmebotKey);

			const res = await fetch(url.toString(), {
				method: 'GET',
				signal: AbortSignal.timeout(6000)
			});
			if (!res.ok) {
				return { sent: false, channel: 'callmebot', reason: `HTTP ${res.status}` };
			}
			return { sent: true, channel: 'callmebot' };
		}

		if (status.channel === 'webhook') {
			const res = await fetch(cfg.webhookUrl, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					event: 'order.created',
					targetWhatsApp: cfg.targetPhone,
					message: messageText,
					...(metadata ?? {})
				}),
				signal: AbortSignal.timeout(5000)
			});
			if (!res.ok) {
				return { sent: false, channel: 'webhook', reason: `HTTP ${res.status}` };
			}
			return { sent: true, channel: 'webhook' };
		}
	} catch (err) {
		return {
			sent: false,
			channel: status.channel,
			reason: err instanceof Error ? err.message : 'Notification dispatch failed'
		};
	}

	return { sent: false, channel: 'none', reason: 'not_configured' };
}

export async function notifyOwnerNewOrder(
	order: Order,
	origin?: string
): Promise<NotificationDispatchResult> {
	const resolvedOrigin = origin || PUBLIC_SITE_URL || '';
	const text = formatOwnerOrderAlertMessage(order, resolvedOrigin);
	return dispatchTextMessage(text, {
		orderId: order.orderId,
		total: order.total,
		paymentMethod: order.paymentMethod,
		paymentStatus: order.paymentStatus,
		customerName: order.customerDetails.name,
		customerPhone: order.customerDetails.phone
	});
}

export async function sendTestOwnerAlert(origin?: string): Promise<NotificationDispatchResult> {
	const text = [
		`*${BRAND.name} — Test Notification*`,
		`Your automated WhatsApp website order alerts are working!`,
		origin ? `Store URL: ${origin}` : ''
	]
		.filter(Boolean)
		.join('\n');

	return dispatchTextMessage(text, { event: 'test.alert' });
}
