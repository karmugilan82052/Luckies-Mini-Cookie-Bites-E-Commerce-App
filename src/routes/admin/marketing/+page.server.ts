import type { PageServerLoad } from './$types';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { getAllProductsAdmin, getStoreSettings } from '#lib/server/catalogue';
import { getNotificationStatus } from '#lib/server/whatsapp-notify';
import type { Banner, Coupon } from '#lib/types';

export const load: PageServerLoad = async ({ locals }) => {
	const notificationStatus = getNotificationStatus();
	if (!locals.user?.admin || !isFirebaseAdminConfigured()) {
		const settings = await getStoreSettings();
		return {
			coupons: [] as Coupon[],
			banners: [] as Banner[],
			featuredProducts: [],
			settings,
			notificationStatus
		};
	}

	const db = getAdminDb();
	const [couponsSnap, bannersSnap, products, settings] = await Promise.all([
		db.collection('coupons').get(),
		db.collection('banners').get(),
		getAllProductsAdmin(),
		getStoreSettings()
	]);

	return {
		coupons: couponsSnap.docs.map((d) => d.data() as Coupon),
		banners: bannersSnap.docs.map((d) => d.data() as Banner),
		featuredProducts: products,
		settings,
		notificationStatus
	};
};

