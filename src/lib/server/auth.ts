import crypto from 'node:crypto';
import { ADMIN_EMAILS } from '$app/env/private';
import { error, type Cookies } from '@sveltejs/kit';
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import type { SessionUser, UserRole } from '#lib/types';

const SESSION_COOKIE_NAME = '__session';
export { SESSION_COOKIE_NAME };
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 5; // 5 days
const SESSION_VERIFY_CACHE_MS = 90_000;

const sessionCache = new Map<string, { user: SessionUser; expiresAt: number }>();

function hashToken(token: string): string {
	return crypto.createHash('sha256').update(token).digest('hex');
}

export function invalidateSessionCache(token: string | undefined) {
	if (!token) return;
	sessionCache.delete(hashToken(token));
}

export function invalidateUserSessionCaches(uid: string) {
	for (const [key, entry] of sessionCache.entries()) {
		if (entry.user.uid === uid) {
			sessionCache.delete(key);
		}
	}
}

function getBootstrapAdminEmails(): Set<string> {
	const raw = ADMIN_EMAILS ?? '';
	return new Set(
		raw
			.split(',')
			.map((s) => s.trim().toLowerCase())
			.filter(Boolean)
	);
}

export async function createSessionFromIdToken(idToken: string): Promise<{
	sessionCookie: string;
	maxAgeSeconds: number;
	user: SessionUser;
}> {
	const auth = getAdminAuth();
	const db = getAdminDb();

	const decoded = await auth.verifyIdToken(idToken, true);
	const email = decoded.email ?? null;
	const bootstrapAdmins = getBootstrapAdminEmails();
	const isBootstrapAdmin = Boolean(email && bootstrapAdmins.has(email.toLowerCase()));

	const userRef = db.collection('users').doc(decoded.uid);
	const userSnap = await userRef.get();
	const existingData = userSnap.exists ? userSnap.data() : null;

	let role: UserRole =
		decoded.admin === true || existingData?.role === 'admin' || isBootstrapAdmin
			? 'admin'
			: 'customer';

	// Sync custom claims & user document when needed
	if (role === 'admin' && decoded.admin !== true) {
		await auth.setCustomUserClaims(decoded.uid, {
			...(decoded.claims ?? {}),
			admin: true
		});
	}

	if (!userSnap.exists) {
		await userRef.set({
			uid: decoded.uid,
			name: decoded.name || email?.split('@')[0] || 'Customer',
			email: email || '',
			phone: decoded.phone_number || '',
			role,
			addresses: [],
			createdAt: Date.now(),
			updatedAt: Date.now()
		});
	} else if (existingData?.role !== role && role === 'admin') {
		await userRef.update({ role: 'admin', updatedAt: Date.now() });
	}

	const sessionCookie = await auth.createSessionCookie(idToken, {
		expiresIn: SESSION_DURATION_MS
	});

	return {
		sessionCookie,
		maxAgeSeconds: Math.floor(SESSION_DURATION_MS / 1000),
		user: {
			uid: decoded.uid,
			email,
			name: (existingData?.name as string) || decoded.name || null,
			role,
			admin: role === 'admin'
		}
	};
}

export async function verifySessionFromCookies(cookies: Cookies): Promise<SessionUser | null> {
	const token = cookies.get(SESSION_COOKIE_NAME);
	if (!token || !isFirebaseAdminConfigured()) {
		return null;
	}

	const key = hashToken(token);
	const cached = sessionCache.get(key);
	if (cached && Date.now() < cached.expiresAt) {
		return cached.user;
	}

	try {
		const auth = getAdminAuth();
		// Always check revocation so disabled users or rotated passwords cannot reuse old cookies
		const decoded = await auth.verifySessionCookie(token, true);
		const email = decoded.email ?? null;
		const bootstrapAdmins = getBootstrapAdminEmails();
		const isBootstrapAdmin = Boolean(email && bootstrapAdmins.has(email.toLowerCase()));

		let name: string | null = (decoded.name as string) || null;
		let isAdmin = isBootstrapAdmin;

		if (!isBootstrapAdmin || !name) {
			const db = getAdminDb();
			const userSnap = await db.collection('users').doc(decoded.uid).get();
			const data = userSnap.exists ? userSnap.data() : null;
			isAdmin = isBootstrapAdmin || (decoded.admin === true && data?.role === 'admin');
			name = (data?.name as string) || name;
		}

		const user: SessionUser = {
			uid: decoded.uid,
			email,
			name,
			role: isAdmin ? 'admin' : 'customer',
			admin: isAdmin
		};

		sessionCache.set(key, { user, expiresAt: Date.now() + SESSION_VERIFY_CACHE_MS });
		return user;
	} catch {
		sessionCache.delete(key);
		return null;
	}
}

export function requireUser(locals: App.Locals): SessionUser {
	if (!locals.user) {
		throw error(401, 'Authentication required');
	}
	return locals.user;
}

export function requireAdmin(locals: App.Locals): SessionUser {
	if (!locals.user) {
		throw error(401, 'Authentication required');
	}
	if (!locals.user.admin || locals.user.role !== 'admin') {
		throw error(403, 'Administrator privileges required');
	}
	return locals.user;
}

