import type { Product } from '#lib/types';

export interface ProductGroup {
	key: string;
	name: string;
	flavour: string;
	category: string;
	description: string;
	variants: Product[];
	defaultVariant: Product;
}

function parseWeightGrams(weight: string): number {
	const match = weight.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(kg|g)/);
	if (!match) return Number.MAX_SAFE_INTEGER;
	const num = Number(match[1]);
	return match[2] === 'kg' ? num * 1000 : num;
}

export function groupProductsByFlavour(products: Product[]): ProductGroup[] {
	const map = new Map<string, Product[]>();

	for (const p of products) {
		const key = `${p.category}::${p.flavour}::${p.name}`.toLowerCase();
		const list = map.get(key) ?? [];
		list.push(p);
		map.set(key, list);
	}

	const groups: ProductGroup[] = [];
	for (const [key, rawVariants] of map.entries()) {
		const variants = [...rawVariants].sort(
			(a, b) => parseWeightGrams(a.weight) - parseWeightGrams(b.weight) || a.price - b.price
		);
		const defaultVariant =
			variants.find((v) => v.weight === '100g' && v.stock > 0) ??
			variants.find((v) => v.stock > 0) ??
			variants[0];

		groups.push({
			key,
			name: defaultVariant.name,
			flavour: defaultVariant.flavour,
			category: defaultVariant.category,
			description: defaultVariant.description,
			variants,
			defaultVariant
		});
	}

	return groups;
}

