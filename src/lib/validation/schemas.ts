import { z } from 'zod';

/** Allows only http(s) URLs or safe root-relative paths (rejecting javascript:, data:, //protocol-relative). */
export const safeMediaUrlSchema = z
	.string()
	.trim()
	.max(1000)
	.refine((val) => {
		if (val.startsWith('/') && !val.startsWith('//')) return true;
		try {
			const parsed = new URL(val);
			return parsed.protocol === 'https:' || parsed.protocol === 'http:';
		} catch {
			return false;
		}
	}, 'Use a valid https:// URL or relative /path');

export const checkoutCustomerSchema = z
	.object({
		name: z.string().trim().min(2, 'Please enter your full name').max(120),
		phone: z
			.string()
			.trim()
			.regex(/^(\+91[\-\s]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
		email: z.string().trim().email('Enter a valid email address').max(160),
		deliveryType: z.enum(['DELIVERY', 'PICKUP']).optional().default('DELIVERY'),
		address: z.string().trim().max(400).optional().default(''),
		city: z.string().trim().max(100).optional().default(''),
		state: z.string().trim().max(100).optional().default(''),
		pincode: z.string().trim().optional().default(''),
		notes: z.string().trim().max(500).optional().default('')
	})
	.superRefine((val, ctx) => {
		if (val.deliveryType !== 'PICKUP') {
			if (val.address.length < 8) {
				ctx.addIssue({
					code: 'custom',
					path: ['address'],
					message: 'Enter your complete delivery address'
				});
			}
			if (val.city.length < 2) {
				ctx.addIssue({ code: 'custom', path: ['city'], message: 'Enter your city' });
			}
			if (val.state.length < 2) {
				ctx.addIssue({ code: 'custom', path: ['state'], message: 'Enter your state' });
			}
			if (!/^[1-9][0-9]{5}$/.test(val.pincode)) {
				ctx.addIssue({
					code: 'custom',
					path: ['pincode'],
					message: 'Enter a valid 6-digit PIN code'
				});
			}
		}
	});

export const orderItemInputSchema = z.object({
	productId: z.string().trim().min(1).max(120),
	quantity: z.number().int().min(1).max(50)
});

export const createOrderRequestSchema = z.object({
	customerDetails: checkoutCustomerSchema,
	items: z.array(orderItemInputSchema).min(1, 'Your cart is empty').max(50),
	couponCode: z.string().trim().max(40).optional().nullable()
});

export const productInputSchema = z.object({
	name: z.string().trim().min(2, 'Product name is required').max(140),
	slug: z
		.string()
		.trim()
		.min(2)
		.max(160)
		.regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'),
	description: z.string().trim().min(5, 'Description is required').max(2000),
	flavour: z.string().trim().min(1, 'Flavour is required').max(80),
	weight: z.string().trim().min(1, 'Pack size/weight is required').max(60),
	price: z.number().finite().positive('Price must be greater than 0').max(100000),
	images: z.array(safeMediaUrlSchema).max(8),
	category: z.string().trim().min(2).max(80),
	stock: z.number().int().min(0).max(100000),
	active: z.boolean(),
	featured: z.boolean(),
	bestseller: z.boolean().optional().default(false)
});

export const couponInputSchema = z.object({
	code: z
		.string()
		.trim()
		.toUpperCase()
		.min(3, 'Code must be at least 3 characters')
		.max(30)
		.regex(/^[A-Z0-9_-]+$/, 'Only uppercase letters, numbers, _ and - allowed'),
	discountType: z.enum(['PERCENT', 'FLAT']),
	discountValue: z.number().finite().positive().max(10000),
	minimumOrder: z.number().finite().min(0).max(100000),
	expiryDate: z.number().int().positive(),
	active: z.boolean()
});

export const reviewInputSchema = z.object({
	productId: z.string().trim().min(1).max(120),
	rating: z.number().int().min(1).max(5),
	comment: z.string().trim().min(5, 'Please share a few words').max(1000)
});

export const addressInputSchema = z.object({
	label: z.string().trim().min(1).max(40),
	recipientName: z.string().trim().min(2).max(120),
	phone: z.string().trim().regex(/^(\+91[\-\s]?)?[6-9]\d{9}$/, 'Enter a valid mobile number'),
	line1: z.string().trim().min(5).max(250),
	line2: z.string().trim().max(250).optional().default(''),
	city: z.string().trim().min(2).max(100),
	state: z.string().trim().min(2).max(100),
	pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit PIN code'),
	isDefault: z.boolean().optional().default(false)
});

export const orderStatusUpdateSchema = z.object({
	orderStatus: z.enum([
		'NEW',
		'CONFIRMED',
		'PREPARING',
		'DISPATCHED',
		'DELIVERED',
		'CANCELLED',
		'REFUND'
	]),
	paymentStatus: z
		.enum(['PENDING', 'PAID', 'PARTIALLY_PAID', 'FAILED', 'REFUNDED', 'REFUND_PENDING'])
		.optional(),
	amountPaid: z.number().finite().min(0).max(500000).optional(),
	discount: z.number().finite().min(0).max(500000).optional(),
	shippingCharge: z.number().finite().min(0).max(50000).optional(),
	paymentMethod: z
		.enum(['RAZORPAY', 'WHATSAPP', 'UPI', 'CASH', 'BANK_TRANSFER', 'OTHER'])
		.optional(),
	customerDetails: z
		.object({
			name: z.string().trim().min(2).max(120),
			phone: z.string().trim().regex(/^(\+91[\-\s]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
			email: z.string().trim().email().max(160).or(z.literal('')),
			deliveryType: z.enum(['DELIVERY', 'PICKUP']).optional().default('DELIVERY'),
			address: z.string().trim().max(400).optional().default(''),
			city: z.string().trim().max(100).optional().default(''),
			state: z.string().trim().max(100).optional().default(''),
			pincode: z.string().trim().max(10).optional().default(''),
			notes: z.string().trim().max(500).optional().default('')
		})
		.optional(),
	note: z.string().trim().max(300).optional()
});

export const manualOrderCustomerSchema = z
	.object({
		name: z.string().trim().min(2, 'Customer name is required').max(120),
		phone: z
			.string()
			.trim()
			.regex(/^(\+91[\-\s]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit WhatsApp mobile number'),
		email: z.string().trim().email('Invalid email').max(160).or(z.literal('')).optional().default(''),
		deliveryType: z.enum(['DELIVERY', 'PICKUP']).optional().default('DELIVERY'),
		address: z.string().trim().max(400).optional().default(''),
		city: z.string().trim().max(100).optional().default(''),
		state: z.string().trim().max(100).optional().default(''),
		pincode: z.string().trim().optional().default(''),
		notes: z.string().trim().max(500).optional().default('')
	})
	.superRefine((val, ctx) => {
		if (val.deliveryType !== 'PICKUP') {
			if (val.address.length < 5) {
				ctx.addIssue({
					code: 'custom',
					path: ['address'],
					message: 'Delivery address is required'
				});
			}
			if (!/^[1-9][0-9]{5}$/.test(val.pincode)) {
				ctx.addIssue({
					code: 'custom',
					path: ['pincode'],
					message: 'Enter a valid 6-digit PIN code'
				});
			}
		}
	});

export const manualOrderCreateSchema = z.object({
	customerId: z.string().trim().max(120).nullable().optional().default(null),
	customerDetails: manualOrderCustomerSchema,
	items: z.array(orderItemInputSchema).min(1, 'Select at least one product').max(50),
	discount: z.number().finite().min(0).max(500000).optional().default(0),
	shippingCharge: z.number().finite().min(0).max(50000).optional().default(0),
	paymentMethod: z
		.enum(['WHATSAPP', 'UPI', 'CASH', 'BANK_TRANSFER', 'OTHER'])
		.optional()
		.default('WHATSAPP'),
	paymentStatus: z
		.enum(['PENDING', 'PAID', 'PARTIALLY_PAID', 'REFUNDED'])
		.optional()
		.default('PENDING'),
	amountPaid: z.number().finite().min(0).max(500000).optional(),
	orderStatus: z
		.enum(['NEW', 'CONFIRMED', 'PREPARING', 'DISPATCHED', 'DELIVERED'])
		.optional()
		.default('CONFIRMED'),
	note: z.string().trim().max(300).optional().default('')
});

export const storeSettingsSchema = z.object({
	shippingCharge: z.number().finite().min(0).max(5000),
	freeShippingThreshold: z.number().finite().min(0).max(50000).nullable(),
	serviceableInfo: z.string().trim().max(300),
	supportEmail: z.string().trim().email().max(160).or(z.literal('')),
	storeAddress: z.string().trim().max(400),
	legalEntityName: z.string().trim().max(160),
	fssaiNumber: z.string().trim().max(60),
	gstNumber: z.string().trim().max(30).optional().default(''),
	announcementBar: z.string().trim().max(200),
	theme: z.enum(['burgundy', 'espresso', 'pistachio', 'velvet']).optional().default('burgundy')
});

export const deleteCustomerSchema = z
	.object({
		isGuest: z.boolean(),
		uid: z.string().trim().min(1).max(128).nullable().optional(),
		phoneKey: z.string().trim().min(1).max(80).optional(),
		deleteOrders: z.boolean().optional().default(true)
	})
	.superRefine((val, ctx) => {
		if (!val.isGuest && !val.uid) {
			ctx.addIssue({
				code: 'custom',
				path: ['uid'],
				message: 'Customer UID is required to delete a registered account.'
			});
		}
		if (val.isGuest && !val.phoneKey) {
			ctx.addIssue({
				code: 'custom',
				path: ['phoneKey'],
				message: 'Guest identifier is required to delete guest records.'
			});
		}
	});

