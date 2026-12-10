import { json, type RequestHandler } from '@sveltejs/kit';
import { dev } from '$app/env';
import {
	createSessionFromIdToken,
	invalidateSessionCache,
	SESSION_COOKIE_NAME
} from '#lib/server/auth';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';

function isHttpsRequest(url: URL, request: Request): boolean {
	const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
	if (forwardedProto) return forwardedProto === 'https';
	return url.protocol === 'https:' && !dev;
}

export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	const ip = getRateLimitIp(request, getClientAddress);
	const rl = checkRateLimit(`auth-session:${ip}`, 25, 60_000);
	if (!rl.allowed) {
		return json(
			{ error: 'Too many authentication attempts. Please wait a moment.' },
			{ status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
		);
	}

	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin is not configured on the server.' }, { status: 503 });
	}

	try {
		const body = await request.json().catch(() => null);
		const idToken = typeof body?.idToken === 'string' ? body.idToken : '';
		if (!idToken || idToken.length > 8192) {
			return json({ error: 'Missing or malformed Firebase ID token.' }, { status: 400 });
		}

		const { sessionCookie, maxAgeSeconds, user } = await createSessionFromIdToken(idToken);

		cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: isHttpsRequest(url, request),
			// Keep admin logins scoped to the active browser session so reopening browser starts logged out
			...(user.admin ? {} : { maxAge: maxAgeSeconds })
		});

		return json({ user });
	} catch (err) {
		console.error('Session creation error:', err);
		return json({ error: 'Failed to verify authentication session.' }, { status: 401 });
	}
};

export const DELETE: RequestHandler = async ({ cookies, url, request }) => {
	invalidateSessionCache(cookies.get(SESSION_COOKIE_NAME));
	cookies.delete(SESSION_COOKIE_NAME, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: isHttpsRequest(url, request)
	});
	return json({ ok: true });
};
