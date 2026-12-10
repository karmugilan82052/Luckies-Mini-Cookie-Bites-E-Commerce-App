import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getActiveProducts, getProductBySlug, getProductReviews } from '#lib/server/catalogue';

export const load: PageServerLoad = async ({ params }) => {
	const product = await getProductBySlug(params.slug);
	if (!product) {
		throw error(404, 'Product not found');
	}

	const [{ products }, reviews] = await Promise.all([
		getActiveProducts(),
		getProductReviews(product.id)
	]);

	const relatedProducts = products
		.filter((p) => p.id !== product.id && (p.flavour === product.flavour || p.category === product.category))
		.slice(0, 4);

	return {
		product,
		relatedProducts,
		reviews
	};
};

