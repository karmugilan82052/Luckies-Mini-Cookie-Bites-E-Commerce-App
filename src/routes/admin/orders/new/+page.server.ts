import type { PageServerLoad } from './$types';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { getAdminProductsCached, getAdminUsersCached } from '#lib/server/admin-data';
import { getStoreSettings } from '#lib/server/catalogue';
import type { UserProfile } from '#lib/types';

export const load: PageServerLoad = async ({ locals }) => {
	const settings = await getStoreSettings();
	if (!locals.user?.admin || !isFirebaseAdminConfigured()) {
		return {
			products: [],
			customers: [] as UserProfile[],
			settings
		};
	}

	const [products, customers] = await Promise.all([
		getAdminProductsCached(),
		getAdminUsersCached()
	]);

	return {
		products: products.filter((p) => p.active),
		customers,
		settings
	};
};
