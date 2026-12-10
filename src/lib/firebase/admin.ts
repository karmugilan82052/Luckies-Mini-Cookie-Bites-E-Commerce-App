import dns from 'node:dns';
import {
	FIREBASE_CLIENT_EMAIL,
	FIREBASE_PRIVATE_KEY,
	FIREBASE_PROJECT_ID
} from '$app/env/private';
import { PUBLIC_FIREBASE_STORAGE_BUCKET } from '$app/env/public';
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage, type Storage } from 'firebase-admin/storage';

// Avoid slow Windows IPv6 fallback delays when reaching Google APIs
dns.setDefaultResultOrder('ipv4first');

function getServiceAccountConfig() {
	const projectId = FIREBASE_PROJECT_ID?.trim();
	const clientEmail = FIREBASE_CLIENT_EMAIL?.trim();
	const privateKey = FIREBASE_PRIVATE_KEY?.trim()
		.replace(/^["']|["']$/g, '')
		.replace(/\\n/g, '\n');

	if (!projectId || !clientEmail || !privateKey) {
		return null;
	}

	return { projectId, clientEmail, privateKey };
}

export function isFirebaseAdminConfigured(): boolean {
	return getServiceAccountConfig() !== null;
}

function getAdminApp(): App {
	if (getApps().length > 0) {
		return getApp();
	}

	const serviceAccount = getServiceAccountConfig();
	if (!serviceAccount) {
		throw new Error(
			'Firebase Admin is not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.'
		);
	}

	return initializeApp({
		credential: cert(serviceAccount),
		storageBucket: PUBLIC_FIREBASE_STORAGE_BUCKET || `${serviceAccount.projectId}.appspot.com`
	});
}

export function getAdminAuth(): Auth {
	return getAuth(getAdminApp());
}

let cachedDb: Firestore | null = null;

export function getAdminDb(): Firestore {
	if (cachedDb) return cachedDb;
	const app = getAdminApp();
	try {
		cachedDb = initializeFirestore(app, {
			preferRest: true
		});
	} catch {
		cachedDb = getFirestore(app);
	}
	return cachedDb;
}

export function getAdminStorage(): Storage {
	return getStorage(getAdminApp());
}
