import type { PageServerLoad } from './$types';
import { getActiveProducts } from '#lib/server/catalogue';

export const load: PageServerLoad = async () => {
	const { products } = await getActiveProducts();

	const cookiePacks = products.filter((p) => p.category === 'Mini Cookies');
	const dips = products.filter((p) => p.category === 'Chocolate Dips & Spreads');
	const giftBoxes = products.filter(
		(p) => p.category === 'Gift Boxes' || p.category === 'Custom Gift Hampers'
	);

	return {
		cookiePacks,
		dips,
		giftBoxes
	};
};

