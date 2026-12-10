import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import type { Order, Product, UserProfile } from '#lib/types';

const ADMIN_CACHE_TTL_MS = 60_000;

let adminOrdersCache: { data: Order[]; expiresAt: number } | null = null;
let adminProductsCache: { data: Product[]; expiresAt: number } | null = null;
let adminUsersCache: { data: UserProfile[]; expiresAt: number } | null = null;

export function invalidateAdminDataCache(kind?: 'orders' | 'products' | 'users') {
	if (!kind || kind === 'orders') adminOrdersCache = null;
	if (!kind || kind === 'products') adminProductsCache = null;
	if (!kind || kind === 'users') adminUsersCache = null;
}

export async function getAdminOrdersCached(): Promise<Order[]> {
	if (!isFirebaseAdminConfigured()) return [];
	if (adminOrdersCache && Date.now() < adminOrdersCache.expiresAt) {
		return adminOrdersCache.data;
	}
	const db = getAdminDb();
	const snap = await db.collection('orders').get();
	const data = snap.docs
		.map((d) => d.data() as Order)
		.sort((a, b) => b.createdAt - a.createdAt);
	adminOrdersCache = { data, expiresAt: Date.now() + ADMIN_CACHE_TTL_MS };
	return data;
}

export async function getAdminProductsCached(): Promise<Product[]> {
	if (!isFirebaseAdminConfigured()) return [];
	if (adminProductsCache && Date.now() < adminProductsCache.expiresAt) {
		return adminProductsCache.data;
	}
	const db = getAdminDb();
	const snap = await db.collection('products').get();
	const data = snap.docs
		.map((d) => d.data() as Product)
		.sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
	adminProductsCache = { data, expiresAt: Date.now() + ADMIN_CACHE_TTL_MS };
	return data;
}

export async function getAdminUsersCached(): Promise<UserProfile[]> {
	if (!isFirebaseAdminConfigured()) return [];
	if (adminUsersCache && Date.now() < adminUsersCache.expiresAt) {
		return adminUsersCache.data;
	}
	const db = getAdminDb();
	const snap = await db.collection('users').get();
	const data = snap.docs.map((d) => d.data() as UserProfile);
	adminUsersCache = { data, expiresAt: Date.now() + ADMIN_CACHE_TTL_MS };
	return data;
}
