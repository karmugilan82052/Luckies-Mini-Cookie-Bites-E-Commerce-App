import type { PageServerLoad } from './$types';
import { getAllProductsAdmin } from '#lib/server/catalogue';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user?.admin) {
		return { products: [] };
	}
	const products = await getAllProductsAdmin();
	return { products };
};

