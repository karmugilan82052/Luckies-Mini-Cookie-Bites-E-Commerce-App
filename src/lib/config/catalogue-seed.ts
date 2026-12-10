import { FLAVOUR_PACK_PRICES, INITIAL_FLAVOURS, INITIAL_PACK_SIZES } from './brand';
import { slugify } from '#lib/utils/format';
import type { Product, StoreSettings } from '#lib/types';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
	shippingCharge: 50,
	freeShippingThreshold: null,
	serviceableInfo: 'Delivery charges and serviceability can be configured in Admin Settings.',
	supportEmail: '',
	storeAddress: '',
	legalEntityName: 'Luckies Mini Cookie Bites',
	fssaiNumber: '',
	gstNumber: '',
	announcementBar: 'Tiny Bites, Big Happiness! — Freshly crafted mini cookies & custom gift hampers.',
	theme: 'burgundy'
};

function buildCoreCookieProducts(): Product[] {
	const now = Date.now();
	const items: Product[] = [];

	for (const flavour of INITIAL_FLAVOURS) {
		for (const pack of INITIAL_PACK_SIZES) {
			const name = `${flavour} Mini Cookie Bites`;
			const slug = slugify(`${flavour}-mini-cookie-bites-${pack.weight}`);
			const packPrice = FLAVOUR_PACK_PRICES[flavour]?.[pack.weight] ?? pack.price;
			items.push({
				id: slug,
				name,
				slug,
				description: `Signature ${flavour} mini cookie bites crafted in a ${pack.weight} pack — bite-sized indulgence for everyday cravings and sharing.`,
				flavour,
				weight: pack.weight,
				price: packPrice,
				images: [],
				category: 'Mini Cookies',
				stock: 25,
				active: true,
				featured: pack.weight === '250g',
				bestseller:
					(flavour === 'Chocolate' || flavour === 'Pista' || flavour === 'Red Velvet') &&
					pack.weight === '100g',
				createdAt: now,
				updatedAt: now
			});
		}
	}

	return items;
}

function buildAdditionalOfferings(): Product[] {
	const now = Date.now();
	const extras: Array<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>> = [
		{
			name: 'Signature Chocolate Dip',
			slug: 'signature-chocolate-dip',
			description:
				'Smooth chocolate dipping cup crafted to pair with Luckies Mini Cookie Bites.',
			flavour: 'Chocolate',
			weight: 'Dip Cup',
			price: 29,
			images: [],
			category: 'Chocolate Dips & Spreads',
			stock: 20,
			active: true,
			featured: false,
			bestseller: false
		},
		{
			name: 'Nutella Dip Cup',
			slug: 'nutella-dip-cup',
			description:
				'Creamy hazelnut cocoa dip cup paired for dipping your favourite mini cookie bites.',
			flavour: 'Nutella',
			weight: 'Dip Cup',
			price: 49,
			images: [],
			category: 'Chocolate Dips & Spreads',
			stock: 20,
			active: true,
			featured: true,
			bestseller: false
		},
		{
			name: 'Assorted Takeaway Pack',
			slug: 'assorted-takeaway-pack',
			description:
				'Convenient takeaway mini cookie pack ideal for travel, office snacking, and sharing on the go.',
			flavour: 'Assorted',
			weight: 'Takeaway Pack',
			price: 199,
			images: [],
			category: 'Takeaway Packs',
			stock: 15,
			active: true,
			featured: false,
			bestseller: false
		},
		{
			name: 'Luckies Celebration Gift Box',
			slug: 'luckies-celebration-gift-box',
			description:
				'Curated gift box featuring Luckies Mini Cookie Bites selections for birthdays, festivals, and special occasions.',
			flavour: 'Assorted',
			weight: 'Gift Box',
			price: 429,
			images: [],
			category: 'Gift Boxes',
			stock: 12,
			active: true,
			featured: true,
			bestseller: true
		},
		{
			name: 'Custom Gift Hamper',
			slug: 'custom-gift-hamper',
			description:
				'Bespoke Luckies gift hamper tailored with your choice of flavours, dips, and gifting presentation.',
			flavour: 'Assorted',
			weight: 'Custom Hamper',
			price: 799,
			images: [],
			category: 'Custom Gift Hampers',
			stock: 10,
			active: true,
			featured: true,
			bestseller: false
		}
	];

	return extras.map((item) => ({
		...item,
		id: item.slug,
		createdAt: now,
		updatedAt: now
	}));
}

export const INITIAL_CATALOGUE_SEED: Product[] = [
	...buildCoreCookieProducts(),
	...buildAdditionalOfferings()
];

