import type { Handle } from '@sveltejs/kit/hooks';
import { verifySessionFromCookies } from '#lib/server/auth';

const CSP_POLICY = [
	"default-src 'self'",
	"script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://apis.google.com https://www.googletagmanager.com",
	"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
	"font-src 'self' data: https://fonts.gstatic.com",
	"img-src 'self' data: blob: https:",
	"connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://firebasestorage.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://api.razorpay.com https://lumberjack.razorpay.com https://checkout.razorpay.com",
	"frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.firebaseapp.com",
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self' https://api.razorpay.com",
	"frame-ancestors 'none'"
].join('; ');

const PRIVATE_ROUTE_PREFIXES = ['/admin', '/account', '/checkout', '/order/', '/api/'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = await verifySessionFromCookies(event.cookies);

	const response = await resolve(event);
	const headers = new Headers(response.headers);

	headers.set('X-Frame-Options', 'DENY');
	headers.set('X-Content-Type-Options', 'nosniff');
	headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	headers.set(
		'Permissions-Policy',
		'camera=(), microphone=(), geolocation=(), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")'
	);
	headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
	headers.set('X-Permitted-Cross-Domain-Policies', 'none');

	const forwardedProto = event.request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
	if (event.url.protocol === 'https:' || forwardedProto === 'https') {
		headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}

	const path = event.url.pathname;
	const isInvoicePdf = path.startsWith('/api/invoices/');
	if (!isInvoicePdf) {
		headers.set('Content-Security-Policy', CSP_POLICY);
	}

	if (PRIVATE_ROUTE_PREFIXES.some((prefix) => path.startsWith(prefix))) {
		if (!headers.has('Cache-Control')) {
			headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
		}
		headers.set('X-Robots-Tag', 'noindex, nofollow');
	}

	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
};
