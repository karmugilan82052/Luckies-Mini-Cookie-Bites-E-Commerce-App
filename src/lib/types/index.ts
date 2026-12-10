export type UserRole = 'customer' | 'admin';

export interface SessionUser {
	uid: string;
	email: string | null;
	name: string | null;
	role: UserRole;
	admin: boolean;
}

export interface Address {
	id: string;
	label: string;
	recipientName: string;
	phone: string;
	line1: string;
	line2?: string;
	city: string;
	state: string;
	pincode: string;
	isDefault?: boolean;
}

export interface UserProfile {
	uid: string;
	name: string;
	email: string;
	phone: string;
	role: UserRole;
	addresses?: Address[];
	createdAt: number;
	updatedAt?: number;
}

export interface Product {
	id: string;
	name: string;
	slug: string;
	description: string;
	flavour: string;
	weight: string;
	price: number;
	images: string[];
	category: string;
	stock: number;
	active: boolean;
	featured: boolean;
	bestseller?: boolean;
	createdAt: number;
	updatedAt: number;
}

export interface CartItem {
	productId: string;
	name: string;
	slug: string;
	flavour: string;
	weight: string;
	price: number;
	image: string;
	quantity: number;
	maxStock: number;
}

export type OrderStatus =
	| 'NEW'
	| 'CONFIRMED'
	| 'PREPARING'
	| 'DISPATCHED'
	| 'DELIVERED'
	| 'CANCELLED'
	| 'REFUND';

export type PaymentStatus =
	| 'PENDING'
	| 'PAID'
	| 'PARTIALLY_PAID'
	| 'FAILED'
	| 'REFUNDED'
	| 'REFUND_PENDING';

export type PaymentMethod =
	| 'RAZORPAY'
	| 'WHATSAPP'
	| 'UPI'
	| 'CASH'
	| 'BANK_TRANSFER'
	| 'OTHER';

export type OrderSource = 'WEBSITE' | 'WHATSAPP';

export type DeliveryType = 'DELIVERY' | 'PICKUP';

export interface CustomerDetails {
	name: string;
	phone: string;
	email: string;
	deliveryType?: DeliveryType;
	address: string;
	city: string;
	state: string;
	pincode: string;
	notes?: string;
}

export interface OrderItem {
	productId: string;
	name: string;
	slug: string;
	flavour: string;
	weight: string;
	unitPrice: number;
	quantity: number;
	lineTotal: number;
	image?: string;
}

export interface InvoiceMetadata {
	invoiceNumber: string;
	orderId: string;
	invoiceDate: number;
	storagePath?: string;
	storageUploaded?: boolean;
	generatedBy?: string;
	updatedAt: number;
}

export interface Order {
	id: string;
	orderId: string;
	source?: OrderSource;
	customerId: string | null;
	customerDetails: CustomerDetails;
	items: OrderItem[];
	subtotal: number;
	shippingCharge: number;
	discount: number;
	couponCode?: string | null;
	total: number;
	amountPaid?: number;
	paymentMethod: PaymentMethod;
	paymentStatus: PaymentStatus;
	orderStatus: OrderStatus;
	invoiceNumber?: string;
	invoiceDate?: number;
	invoiceStoragePath?: string;
	createdByAdmin?: string;
	razorpayOrderId?: string;
	razorpayPaymentId?: string;
	razorpaySignature?: string;
	refundId?: string;
	refundAmount?: number;
	statusHistory?: Array<{
		status: OrderStatus;
		note?: string;
		updatedAt: number;
		updatedBy?: string;
	}>;
	createdAt: number;
	updatedAt: number;
}

export interface Coupon {
	id: string;
	code: string;
	discountType: 'PERCENT' | 'FLAT';
	discountValue: number;
	minimumOrder: number;
	expiryDate: number;
	active: boolean;
	createdAt?: number;
}

export interface Review {
	id: string;
	productId: string;
	customerId: string;
	customerName: string;
	rating: number;
	comment: string;
	verified?: boolean;
	createdAt: number;
}

export interface Banner {
	id: string;
	title: string;
	subtitle: string;
	ctaLabel: string;
	ctaHref: string;
	imageUrl: string;
	active: boolean;
	sortOrder: number;
}

export type StoreTheme = 'burgundy' | 'espresso' | 'pistachio' | 'velvet';

export interface StoreSettings {
	shippingCharge: number;
	freeShippingThreshold: number | null;
	serviceableInfo: string;
	supportEmail: string;
	storeAddress: string;
	legalEntityName: string;
	fssaiNumber: string;
	gstNumber?: string;
	announcementBar: string;
	theme?: StoreTheme;
}

