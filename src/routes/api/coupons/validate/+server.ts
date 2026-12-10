import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { evaluateCoupon } from '#lib/server/orders';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';

const validateCouponSchema = z.object({
	code: z.string().trim().min(1).max(40),
	subtotal: z.number().finite().nonnegative()
});

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const ip = getRateLimitIp(request, getClientAddress);
	const rl = checkRateLimit(`coupon:${ip}`, 20, 60_000);
	if (!rl.allowed) {
		return json({ error: 'Too many coupon attempts. Please wait a moment.' }, { status: 429 });
	}

	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Coupon validation requires Firebase configuration.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = validateCouponSchema.safeParse(body);
	if (!parsed.success) {
		return json({ error: 'Invalid coupon request' }, { status: 400 });
	}

	const result = await evaluateCoupon(parsed.data.code, parsed.data.subtotal);
	if (result.error || !result.coupon) {
		return json({ error: result.error || 'Invalid coupon code' }, { status: 400 });
	}

	return json({
		code: result.coupon.code,
		discount: result.discount,
		discountType: result.coupon.discountType,
		discountValue: result.coupon.discountValue
	});
};

