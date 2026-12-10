import crypto from 'node:crypto';
import { dev } from '$app/env';
import {
	FIREBASE_PRIVATE_KEY,
	ORDER_TOKEN_SECRET,
	RAZORPAY_KEY_SECRET
} from '$app/env/private';

const KEY_DERIVATION_CONTEXT = 'luckies-order-view-hmac-v2';

function getSigningKey(): Buffer {
	const rawSecret =
		process.env.ORDER_TOKEN_SECRET ||
		ORDER_TOKEN_SECRET ||
		process.env.RAZORPAY_KEY_SECRET ||
		RAZORPAY_KEY_SECRET ||
		process.env.FIREBASE_PRIVATE_KEY ||
		FIREBASE_PRIVATE_KEY;

	if (!rawSecret) {
		if (!dev && process.env.VITEST !== 'true' && process.env.NODE_ENV !== 'test') {
			throw new Error(
				'Order token signing secret is not configured. Set ORDER_TOKEN_SECRET in .env.'
			);
		}
		return crypto
			.createHash('sha256')
			.update(`${KEY_DERIVATION_CONTEXT}:local-dev-only`)
			.digest();
	}

	// Derive a dedicated 256-bit HMAC key with domain separation instead of reusing raw secrets directly
	return crypto.createHash('sha256').update(`${KEY_DERIVATION_CONTEXT}:${rawSecret}`).digest();
}

export function generateOrderViewToken(orderId: string, scope: 'view' | 'invoice' = 'view'): string {
	const key = getSigningKey();
	return crypto
		.createHmac('sha256', key)
		.update(`order-${scope}:${orderId}`)
		.digest('base64url');
}

export function verifyOrderViewToken(
	orderId: string,
	token: string | null,
	scope: 'view' | 'invoice' = 'view'
): boolean {
	if (!token || !orderId) return false;
	const key = getSigningKey();
	const expected = crypto
		.createHmac('sha256', key)
		.update(`order-${scope}:${orderId}`)
		.digest('base64url');

	const expectedBuf = Buffer.from(expected, 'utf8');
	const actualBuf = Buffer.from(token, 'utf8');
	if (expectedBuf.length !== actualBuf.length) return false;
	if (crypto.timingSafeEqual(expectedBuf, actualBuf)) return true;

	// Allow a 'view' token (issued at checkout / WhatsApp order) to also authorize invoice download
	if (scope === 'invoice') {
		const viewExpected = crypto
			.createHmac('sha256', key)
			.update(`order-view:${orderId}`)
			.digest('base64url');
		const viewBuf = Buffer.from(viewExpected, 'utf8');
		if (viewBuf.length === actualBuf.length && crypto.timingSafeEqual(viewBuf, actualBuf)) {
			return true;
		}
	}

	return false;
}

export function resolvePublicOrigin(
	requestUrl: URL,
	request: Request,
	configuredSiteUrl: string
): string {
	const cleanConfigured = configuredSiteUrl.trim().replace(/\/$/, '');
	const isConfiguredLocal =
		!cleanConfigured ||
		/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanConfigured);

	if (!isConfiguredLocal) {
		return cleanConfigured;
	}

	const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
	const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
	if (forwardedHost && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(forwardedHost)) {
		const proto = forwardedProto === 'http' || forwardedProto === 'https' ? forwardedProto : 'https';
		return `${proto}://${forwardedHost}`;
	}

	return requestUrl.origin.replace(/\/$/, '');
}
