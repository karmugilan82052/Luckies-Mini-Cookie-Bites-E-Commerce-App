import type { PageServerLoad } from './$types';
import { getActiveBanners, getActiveProducts, getVerifiedReviews } from '#lib/server/catalogue';

export const load: PageServerLoad = async () => {
	const [{ products }, banners, reviews] = await Promise.all([
		getActiveProducts(),
		getActiveBanners(),
		getVerifiedReviews(6)
	]);

	const featuredProducts = products.filter((p) => p.featured).slice(0, 8);
	const bestsellers = products.filter((p) => p.bestseller).slice(0, 4);
	const hampersAndGifts = products
		.filter((p) => p.category === 'Gift Boxes' || p.category === 'Custom Gift Hampers')
		.slice(0, 4);

	return {
		featuredProducts: featuredProducts.length > 0 ? featuredProducts : products.slice(0, 4),
		bestsellers: bestsellers.length > 0 ? bestsellers : products.slice(0, 4),
		hampersAndGifts,
		banners,
		reviews
	};
};

