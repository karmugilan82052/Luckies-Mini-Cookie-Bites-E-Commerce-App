import { browser } from '$app/env';
import {
	PUBLIC_FIREBASE_API_KEY,
	PUBLIC_FIREBASE_APP_ID,
	PUBLIC_FIREBASE_AUTH_DOMAIN,
	PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
	PUBLIC_FIREBASE_PROJECT_ID,
	PUBLIC_FIREBASE_STORAGE_BUCKET
} from '$app/env/public';
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

const firebaseConfig = {
	apiKey: PUBLIC_FIREBASE_API_KEY,
	authDomain: PUBLIC_FIREBASE_AUTH_DOMAIN,
	projectId: PUBLIC_FIREBASE_PROJECT_ID,
	storageBucket: PUBLIC_FIREBASE_STORAGE_BUCKET,
	messagingSenderId: PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
	appId: PUBLIC_FIREBASE_APP_ID
};

export function isFirebaseClientConfigured(): boolean {
	return Boolean(
		firebaseConfig.apiKey &&
			firebaseConfig.authDomain &&
			firebaseConfig.projectId &&
			firebaseConfig.appId
	);
}

let cachedApp: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp | null {
	if (!browser || !isFirebaseClientConfigured()) return null;
	if (!cachedApp) {
		cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
	}
	return cachedApp;
}

export function getClientAuth(): Auth | null {
	const app = getFirebaseApp();
	return app ? getAuth(app) : null;
}

export function getClientDb(): Firestore | null {
	const app = getFirebaseApp();
	return app ? getFirestore(app) : null;
}

export function getClientStorage(): FirebaseStorage | null {
	const app = getFirebaseApp();
	return app ? getStorage(app) : null;
}
