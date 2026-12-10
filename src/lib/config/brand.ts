export const BRAND = {
	name: 'Luckies Mini Cookie Bites',
	shortName: 'Luckies',
	tagline: 'Tiny Bites, Big Happiness!',
	businessType: 'Mini Cookies, Bakery & Gift Hampers',
	whatsappNumber: '919629508118',
	whatsappDisplay: '+91 96295 08118',
	whatsappUrl: 'https://wa.me/919629508118',
	instagramUrl: 'https://www.instagram.com/luckiesminicookie/',
	instagramHandle: '@luckiesminicookie',
	currency: 'INR',
	currencySymbol: '₹'
} as const;

export const INITIAL_FLAVOURS = ['Pista', 'Badam', 'Chocolate', 'Red Velvet', 'Coffee'] as const;

export const FLAVOUR_PACK_PRICES: Record<string, Record<string, number>> = {
	Chocolate: { '50g': 59, '100g': 119, '250g': 279, '500g': 549 },
	Coffee: { '50g': 59, '100g': 109, '250g': 249, '500g': 499 },
	'Red Velvet': { '50g': 59, '100g': 119, '250g': 269, '500g': 529 },
	Badam: { '50g': 65, '100g': 119, '250g': 279, '500g': 529 },
	Pista: { '50g': 69, '100g': 139, '250g': 329, '500g': 629 }
};

export const INITIAL_PACK_SIZES = [
	{ weight: '50g', price: 59 },
	{ weight: '100g', price: 109 },
	{ weight: '250g', price: 249 },
	{ weight: '500g', price: 499 }
] as const;

export const PRODUCT_CATEGORIES = [
	'Mini Cookies',
	'Chocolate Dips & Spreads',
	'Takeaway Packs',
	'Gift Boxes',
	'Custom Gift Hampers'
] as const;

