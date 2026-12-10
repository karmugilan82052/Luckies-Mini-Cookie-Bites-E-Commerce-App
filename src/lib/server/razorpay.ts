import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import {
	RAZORPAY_KEY_ID,
	RAZORPAY_KEY_SECRET,
	RAZORPAY_WEBHOOK_SECRET
} from '$app/env/private';

function getKeyId(): string {
	return process.env.RAZORPAY_KEY_ID || RAZORPAY_KEY_ID;
}

function getKeySecret(): string {
	return process.env.RAZORPAY_KEY_SECRET || RAZORPAY_KEY_SECRET;
}

function getWebhookSecret(): string {
	return process.env.RAZORPAY_WEBHOOK_SECRET || RAZORPAY_WEBHOOK_SECRET;
}

export function isRazorpayConfigured(): boolean {
	return Boolean(getKeyId() && getKeySecret());
}

export function getRazorpayClient(): Razorpay {
	const keyId = getKeyId();
	const keySecret = getKeySecret();
	if (!keyId || !keySecret) {
		throw new Error('Razorpay credentials are not configured on the server.');
	}

	return new Razorpay({
		key_id: keyId,
		key_secret: keySecret
	});
}

export function verifyRazorpayPaymentSignature(params: {
	razorpayOrderId: string;
	razorpayPaymentId: string;
	razorpaySignature: string;
}): boolean {
	const secret = getKeySecret();
	if (!secret) return false;

	const payload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
	const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');

	const expectedBuf = Buffer.from(expected, 'utf8');
	const actualBuf = Buffer.from(params.razorpaySignature, 'utf8');

	if (expectedBuf.length !== actualBuf.length) return false;
	return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyRazorpayWebhookSignature(rawBody: string, signatureHeader: string): boolean {
	const webhookSecret = getWebhookSecret();
	if (!webhookSecret || !signatureHeader) return false;

	const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
	const expectedBuf = Buffer.from(expected, 'utf8');
	const actualBuf = Buffer.from(signatureHeader, 'utf8');

	if (expectedBuf.length !== actualBuf.length) return false;
	return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
