import { json, type RequestHandler } from '@sveltejs/kit';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { requireAdmin } from '#lib/server/auth';
import { resolvePublicOrigin } from '#lib/server/order-token';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { getNotificationStatus, sendTestOwnerAlert } from '#lib/server/whatsapp-notify';

export const POST: RequestHandler = async ({ locals, request, url, getClientAddress }) => {
	const adminUser = requireAdmin(locals);
	const rl = checkRateLimit(
		`admin-test-notify:${adminUser.uid}:${getRateLimitIp(request, getClientAddress)}`,
		10,
		60_000
	);
	if (!rl.allowed) {
		return json({ error: 'Too many test notifications. Please wait a minute.' }, { status: 429 });
	}

	const status = getNotificationStatus();
	if (!status.configured) {
		return json(
			{
				error:
					'No automated WhatsApp alert provider is configured in .env yet (CALLMEBOT_WHATSAPP_APIKEY, WHATSAPP_CLOUD_ACCESS_TOKEN, or ORDER_NOTIFY_WEBHOOK_URL).'
			},
			{ status: 400 }
		);
	}

	const origin = resolvePublicOrigin(url, request, PUBLIC_SITE_URL || '');
	const result = await sendTestOwnerAlert(origin);
	if (!result.sent) {
		return json(
			{ error: result.reason || 'Test notification failed to dispatch' },
			{ status: 502 }
		);
	}

	return json({ ok: true, channel: result.channel, targetPhone: status.targetPhone });
};
