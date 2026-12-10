import type { PageServerLoad } from './$types';
import { getActiveProducts } from '#lib/server/catalogue';

export const load: PageServerLoad = async ({ url }) => {
	const { products } = await getActiveProducts();

	return {
		products,
		initialQuery: {
			q: url.searchParams.get('q') ?? '',
			flavour: url.searchParams.get('flavour') ?? 'All',
			weight: url.searchParams.get('weight') ?? 'All',
			category: url.searchParams.get('category') ?? 'All',
			sort: url.searchParams.get('sort') ?? 'featured'
		}
	};
};

