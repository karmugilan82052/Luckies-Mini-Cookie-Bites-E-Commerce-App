import { invalidateAll } from '$app/navigation';
import {
	createUserWithEmailAndPassword,
	onAuthStateChanged,
	signInWithEmailAndPassword,
	signOut,
	updateProfile
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { getClientAuth, getClientDb } from '#lib/firebase/client';
import type { SessionUser } from '#lib/types';

function formatFirebaseAuthError(err: unknown, fallback: string): string {
	const code =
		err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
	switch (code) {
		case 'auth/invalid-credential':
		case 'auth/wrong-password':
		case 'auth/user-not-found':
			return 'Incorrect email or password. Please check and try again.';
		case 'auth/email-already-in-use':
			return 'An account with this email already exists. Please sign in instead.';
		case 'auth/weak-password':
			return 'Password is too weak. Use at least 8 characters with letters and numbers.';
		case 'auth/too-many-requests':
			return 'Too many failed attempts. Please wait a few minutes and try again.';
		case 'auth/network-request-failed':
			return 'Network error while contacting authentication service. Please check your connection.';
		default:
			return err instanceof Error ? err.message : fallback;
	}
}

export async function syncSessionWithServer(idToken: string): Promise<SessionUser> {
	const res = await fetch('/api/auth/session', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ idToken })
	});
	const payload = await res.json().catch(() => ({}));
	if (!res.ok) {
		throw new Error(payload.error || 'Failed to sync session');
	}
	return payload.user as SessionUser;
}

export async function registerCustomer(params: {
	name: string;
	email: string;
	phone: string;
	password: string;
}) {
	if (params.password.length < 8 || !/[a-zA-Z]/.test(params.password) || !/\d/.test(params.password)) {
		throw new Error('Password must be at least 8 characters and include both letters and numbers.');
	}

	const auth = getClientAuth();
	const db = getClientDb();
	if (!auth || !db) {
		throw new Error('Firebase is not configured yet. Please configure .env keys.');
	}

	try {
		const credential = await createUserWithEmailAndPassword(auth, params.email, params.password);
		await updateProfile(credential.user, { displayName: params.name });

		await setDoc(doc(db, 'users', credential.user.uid), {
			uid: credential.user.uid,
			name: params.name,
			email: params.email,
			phone: params.phone,
			role: 'customer',
			addresses: [],
			createdAt: Date.now(),
			updatedAt: Date.now()
		});

		const idToken = await credential.user.getIdToken(true);
		const user = await syncSessionWithServer(idToken);
		await invalidateAll();
		return user;
	} catch (err) {
		throw new Error(formatFirebaseAuthError(err, 'Registration failed'));
	}
}

export async function loginCustomer(email: string, password: string): Promise<SessionUser> {
	const auth = getClientAuth();
	if (!auth) {
		throw new Error('Firebase is not configured yet. Please configure .env keys.');
	}

	try {
		const credential = await signInWithEmailAndPassword(auth, email, password);
		const idToken = await credential.user.getIdToken(true);
		const user = await syncSessionWithServer(idToken);
		await invalidateAll();
		return user;
	} catch (err) {
		throw new Error(formatFirebaseAuthError(err, 'Sign-in failed'));
	}
}

export async function logoutCustomer() {
	const auth = getClientAuth();
	if (auth) {
		await signOut(auth).catch(() => {});
	}
	await fetch('/api/auth/session', { method: 'DELETE' });
	await invalidateAll();
}

export function syncAuthListener(getServerUid: () => string | null) {
	const auth = getClientAuth();
	if (!auth) return undefined;

	return onAuthStateChanged(auth, async (fbUser) => {
		const serverUid = getServerUid();
		if (!fbUser) {
			if (serverUid) {
				await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => {});
				await invalidateAll().catch(() => {});
			}
			return;
		}
		// Only sync with server when client Firebase user differs from current server session
		if (fbUser.uid !== serverUid) {
			try {
				const idToken = await fbUser.getIdToken();
				await syncSessionWithServer(idToken);
				await invalidateAll();
			} catch {
				// Ignore transient sync errors
			}
		}
	});
}
