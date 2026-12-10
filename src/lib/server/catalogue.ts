import { INITIAL_CATALOGUE_SEED, DEFAULT_STORE_SETTINGS } from '#lib/config/catalogue-seed';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import type { Banner, Product, Review, StoreSettings } from '#lib/types';

const CACHE_TTL_MS = 5 * 60_000;
const FALLBACK_CACHE_TTL_MS = 15_000;
const FIRESTORE_READ_TIMEOUT_MS = 4_000;

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
	return Promise.race([
		promise,
		new Promise<never>((_, reject) =>
			setTimeout(
				() => reject(new Error(`${label} timed out after ${FIRESTORE_READ_TIMEOUT_MS}ms`)),
				FIRESTORE_READ_TIMEOUT_MS
			)
		)
	]);
}

let productsCache: {
	value: { products: Product[]; source: 'firestore' | 'seed' };
	expiresAt: number;
} | null = null;
let settingsCache: { value: StoreSettings; expiresAt: number } | null = null;
let bannersCache: { value: Banner[]; expiresAt: number } | null = null;
let reviewsCache: { value: Review[]; expiresAt: number } | null = null;

let inflightProducts: Promise<{ products: Product[]; source: 'firestore' | 'seed' }> | null = null;
let inflightSettings: Promise<StoreSettings> | null = null;
let inflightBanners: Promise<Banner[]> | null = null;
let inflightReviews: Promise<Review[]> | null = null;

export function invalidateCatalogueCache() {
	productsCache = null;
	settingsCache = null;
	bannersCache = null;
	reviewsCache = null;
}

function normalizeProduct(id: string, data: Record<string, unknown>): Product {
	return {
		id,
		name: String(data.name ?? ''),
		slug: String(data.slug ?? id),
		description: String(data.description ?? ''),
		flavour: String(data.flavour ?? ''),
		weight: String(data.weight ?? ''),
		price: Number(data.price ?? 0),
		images: Array.isArray(data.images) ? data.images.map(String) : [],
		category: String(data.category ?? 'Mini Cookies'),
		stock: Number(data.stock ?? 0),
		active: Boolean(data.active ?? true),
		featured: Boolean(data.featured ?? false),
		bestseller: Boolean(data.bestseller ?? false),
		createdAt: Number(data.createdAt ?? Date.now()),
		updatedAt: Number(data.updatedAt ?? Date.now())
	};
}

export async function getActiveProducts(): Promise<{
	products: Product[];
	source: 'firestore' | 'seed';
}> {
	if (!isFirebaseAdminConfigured()) {
		return {
			products: INITIAL_CATALOGUE_SEED.filter((p) => p.active),
			source: 'seed'
		};
	}

	if (productsCache && Date.now() < productsCache.expiresAt) {
		return productsCache.value;
	}

	if (inflightProducts) {
		return inflightProducts;
	}

	inflightProducts = (async () => {
		try {
			const db = getAdminDb();
			const snapshot = await withTimeout(db.collection('products').get(), 'products');

			if (snapshot.empty) {
				const result = {
					products: INITIAL_CATALOGUE_SEED.filter((p) => p.active),
					source: 'seed' as const
				};
				productsCache = { value: result, expiresAt: Date.now() + CACHE_TTL_MS };
				return result;
			}

			const products = snapshot.docs
				.map((doc) => normalizeProduct(doc.id, doc.data()))
				.filter((p) => p.active)
				.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));

			const result = { products, source: 'firestore' as const };
			productsCache = { value: result, expiresAt: Date.now() + CACHE_TTL_MS };
			return result;
		} catch (err) {
			console.warn('Firestore getActiveProducts fallback to seed:', err);
			const fallback = {
				products: INITIAL_CATALOGUE_SEED.filter((p) => p.active),
				source: 'seed' as const
			};
			productsCache = { value: fallback, expiresAt: Date.now() + FALLBACK_CACHE_TTL_MS };
			return fallback;
		} finally {
			inflightProducts = null;
		}
	})();

	return inflightProducts;
}

export async function getAllProductsAdmin(): Promise<Product[]> {
	if (!isFirebaseAdminConfigured()) {
		return INITIAL_CATALOGUE_SEED;
	}

	const db = getAdminDb();
	const snapshot = await db.collection('products').get();
	return snapshot.docs
		.map((doc) => normalizeProduct(doc.id, doc.data()))
		.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
	const { products } = await getActiveProducts();
	const cachedMatch = products.find((p) => p.slug === slug || p.id === slug);
	if (cachedMatch) {
		return cachedMatch;
	}

	if (!isFirebaseAdminConfigured()) {
		return null;
	}

	try {
		const db = getAdminDb();
		const directSnap = await db.collection('products').doc(slug).get();
		if (directSnap.exists) {
			const prod = normalizeProduct(directSnap.id, directSnap.data() ?? {});
			return prod.active ? prod : null;
		}

		const querySnap = await db.collection('products').where('slug', '==', slug).limit(1).get();
		if (querySnap.empty) return null;
		const doc = querySnap.docs[0];
		const prod = normalizeProduct(doc.id, doc.data());
		return prod.active ? prod : null;
	} catch (err) {
		console.warn('getProductBySlug error:', err);
		return null;
	}
}

export async function getProductReviews(productId: string): Promise<Review[]> {
	if (!isFirebaseAdminConfigured()) {
		return [];
	}

	try {
		const db = getAdminDb();
		const snapshot = await withTimeout(
			db.collection('reviews').where('productId', '==', productId).get(),
			'product-reviews'
		);

		return snapshot.docs
			.map((doc) => {
				const d = doc.data();
				return {
					id: doc.id,
					productId: String(d.productId ?? productId),
					customerId: String(d.customerId ?? ''),
					customerName: String(d.customerName ?? 'Verified Customer'),
					rating: Number(d.rating ?? 5),
					comment: String(d.comment ?? ''),
					verified: Boolean(d.verified ?? false),
					createdAt: Number(d.createdAt ?? 0)
				};
			})
			.sort((a, b) => b.createdAt - a.createdAt)
			.slice(0, 50);
	} catch (err) {
		console.warn('getProductReviews error:', err);
		return [];
	}
}

export async function getVerifiedReviews(limitCount = 6): Promise<Review[]> {
	if (!isFirebaseAdminConfigured()) {
		return [];
	}

	if (reviewsCache && Date.now() < reviewsCache.expiresAt) {
		return reviewsCache.value.slice(0, limitCount);
	}

	if (!inflightReviews) {
		inflightReviews = (async () => {
			try {
				const db = getAdminDb();
				const snapshot = await withTimeout(db.collection('reviews').limit(50).get(), 'reviews');

				const list = snapshot.docs
					.map((doc) => {
						const d = doc.data();
						return {
							id: doc.id,
							productId: String(d.productId ?? ''),
							customerId: String(d.customerId ?? ''),
							customerName: String(d.customerName ?? 'Customer'),
							rating: Number(d.rating ?? 5),
							comment: String(d.comment ?? ''),
							verified: Boolean(d.verified ?? false),
							createdAt: Number(d.createdAt ?? 0)
						};
					})
					.filter((r) => r.verified)
					.sort((a, b) => b.createdAt - a.createdAt);

				reviewsCache = { value: list, expiresAt: Date.now() + CACHE_TTL_MS };
				return list;
			} catch (err) {
				console.warn('getVerifiedReviews error:', err);
				reviewsCache = { value: [], expiresAt: Date.now() + FALLBACK_CACHE_TTL_MS };
				return [];
			} finally {
				inflightReviews = null;
			}
		})();
	}

	const list = await inflightReviews;
	return list.slice(0, limitCount);
}

export async function getStoreSettings(): Promise<StoreSettings> {
	if (!isFirebaseAdminConfigured()) {
		return DEFAULT_STORE_SETTINGS;
	}

	if (settingsCache && Date.now() < settingsCache.expiresAt) {
		return settingsCache.value;
	}

	if (inflightSettings) {
		return inflightSettings;
	}

	inflightSettings = (async () => {
		try {
			const db = getAdminDb();
			const snap = await withTimeout(db.collection('settings').doc('store').get(), 'settings');
			if (!snap.exists) {
				settingsCache = { value: DEFAULT_STORE_SETTINGS, expiresAt: Date.now() + CACHE_TTL_MS };
				return DEFAULT_STORE_SETTINGS;
			}

			const data = snap.data() ?? {};
			const settings: StoreSettings = {
				shippingCharge: Number(data.shippingCharge ?? DEFAULT_STORE_SETTINGS.shippingCharge),
				freeShippingThreshold:
					data.freeShippingThreshold === null || data.freeShippingThreshold === undefined
						? null
						: Number(data.freeShippingThreshold),
				serviceableInfo: String(data.serviceableInfo ?? DEFAULT_STORE_SETTINGS.serviceableInfo),
				supportEmail: String(data.supportEmail ?? DEFAULT_STORE_SETTINGS.supportEmail),
				storeAddress: String(data.storeAddress ?? DEFAULT_STORE_SETTINGS.storeAddress),
				legalEntityName: String(data.legalEntityName ?? DEFAULT_STORE_SETTINGS.legalEntityName),
				fssaiNumber: String(data.fssaiNumber ?? DEFAULT_STORE_SETTINGS.fssaiNumber),
				gstNumber: String(data.gstNumber ?? ''),
				announcementBar: String(data.announcementBar ?? DEFAULT_STORE_SETTINGS.announcementBar),
				theme: (['burgundy', 'espresso', 'pistachio', 'velvet'].includes(String(data.theme))
					? data.theme
					: 'burgundy') as StoreSettings['theme']
			};
			settingsCache = { value: settings, expiresAt: Date.now() + CACHE_TTL_MS };
			return settings;
		} catch (err) {
			console.warn('getStoreSettings fallback:', err);
			settingsCache = { value: DEFAULT_STORE_SETTINGS, expiresAt: Date.now() + FALLBACK_CACHE_TTL_MS };
			return DEFAULT_STORE_SETTINGS;
		} finally {
			inflightSettings = null;
		}
	})();

	return inflightSettings;
}

export async function getActiveBanners(): Promise<Banner[]> {
	if (!isFirebaseAdminConfigured()) {
		return [];
	}

	if (bannersCache && Date.now() < bannersCache.expiresAt) {
		return bannersCache.value;
	}

	if (inflightBanners) {
		return inflightBanners;
	}

	inflightBanners = (async () => {
		try {
			const db = getAdminDb();
			const snap = await withTimeout(
				db.collection('banners').where('active', '==', true).get(),
				'banners'
			);
			const list = snap.docs
				.map((doc) => {
					const d = doc.data();
					return {
						id: doc.id,
						title: String(d.title ?? ''),
						subtitle: String(d.subtitle ?? ''),
						ctaLabel: String(d.ctaLabel ?? 'Shop Now'),
						ctaHref: String(d.ctaHref ?? '/shop'),
						imageUrl: String(d.imageUrl ?? ''),
						active: Boolean(d.active ?? true),
						sortOrder: Number(d.sortOrder ?? 0)
					};
				})
				.sort((a, b) => a.sortOrder - b.sortOrder);

			bannersCache = { value: list, expiresAt: Date.now() + CACHE_TTL_MS };
			return list;
		} catch (err) {
			console.warn('getActiveBanners error:', err);
			bannersCache = { value: [], expiresAt: Date.now() + FALLBACK_CACHE_TTL_MS };
			return [];
		} finally {
			inflightBanners = null;
		}
	})();

	return inflightBanners;
}

export async function seedInitialCatalogueToFirestore(): Promise<{
	inserted: number;
	skipped: number;
}> {
	const db = getAdminDb();
	const batch = db.batch();
	let inserted = 0;
	let skipped = 0;

	for (const item of INITIAL_CATALOGUE_SEED) {
		const ref = db.collection('products').doc(item.id);
		const snap = await ref.get();
		if (snap.exists) {
			skipped++;
		} else {
			batch.set(ref, item);
			inserted++;
		}
	}

	const settingsRef = db.collection('settings').doc('store');
	const settingsSnap = await settingsRef.get();
	if (!settingsSnap.exists) {
		batch.set(settingsRef, DEFAULT_STORE_SETTINGS);
	}

	if (inserted > 0 || !settingsSnap.exists) {
		await batch.commit();
	}

	invalidateCatalogueCache();
	return { inserted, skipped };
}
