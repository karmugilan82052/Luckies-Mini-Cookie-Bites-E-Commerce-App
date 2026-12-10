import type { LayoutServerLoad } from './$types';
import { getActiveProducts, getStoreSettings } from '#lib/server/catalogue';

export const load: LayoutServerLoad = async ({ locals }) => {
	const [settings, { products }] = await Promise.all([
		getStoreSettings(),
		getActiveProducts()
	]);

	const dipUpsells = products
		.filter((p) => p.category === 'Chocolate Dips & Spreads' && p.stock > 0)
		.slice(0, 3);

	return {
		user: locals.user,
		settings,
		dipUpsells,
		activeProducts: products
	};
};
