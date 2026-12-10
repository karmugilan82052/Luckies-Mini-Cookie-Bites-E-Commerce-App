import crypto from 'node:crypto';
import { getAdminDb } from '#lib/firebase/admin';
import { getStoreSettings } from '#lib/server/catalogue';
import { generateInvoiceNumber } from '#lib/server/invoices';
import type {
	Coupon,
	CustomerDetails,
	Order,
	OrderItem,
	OrderStatus,
	PaymentMethod,
	PaymentStatus,
	StoreSettings
} from '#lib/types';

export function generateOrderCode(): string {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
	return `LMCB-${y}${m}${d}-${rand}`;
}

export function computeShippingCharge(subtotalAfterDiscount: number, settings: StoreSettings): number {
	if (subtotalAfterDiscount <= 0) return 0;
	if (
		settings.freeShippingThreshold !== null &&
		settings.freeShippingThreshold > 0 &&
		subtotalAfterDiscount >= settings.freeShippingThreshold
	) {
		return 0;
	}
	return Math.max(0, Number(settings.shippingCharge || 0));
}

export async function evaluateCoupon(
	code: string | null | undefined,
	subtotal: number
): Promise<{ coupon: Coupon | null; discount: number; error?: string }> {
	const normalized = code?.trim().toUpperCase();
	if (!normalized) {
		return { coupon: null, discount: 0 };
	}

	const db = getAdminDb();
	const snap = await db
		.collection('coupons')
		.where('code', '==', normalized)
		.limit(1)
		.get();

	if (snap.empty) {
		return { coupon: null, discount: 0, error: 'Invalid coupon code' };
	}

	const doc = snap.docs[0];
	const data = doc.data();
	const coupon: Coupon = {
		id: doc.id,
		code: String(data.code),
		discountType: data.discountType === 'PERCENT' ? 'PERCENT' : 'FLAT',
		discountValue: Number(data.discountValue ?? 0),
		minimumOrder: Number(data.minimumOrder ?? 0),
		expiryDate: Number(data.expiryDate ?? 0),
		active: Boolean(data.active ?? false)
	};

	if (!coupon.active) {
		return { coupon: null, discount: 0, error: 'This coupon is currently inactive' };
	}

	if (coupon.expiryDate && Date.now() > coupon.expiryDate) {
		return { coupon: null, discount: 0, error: 'This coupon has expired' };
	}

	if (subtotal < coupon.minimumOrder) {
		return {
			coupon: null,
			discount: 0,
			error: `Minimum order of ₹${coupon.minimumOrder} required for ${coupon.code}`
		};
	}

	let discount = 0;
	if (coupon.discountType === 'PERCENT') {
		discount = Math.round((subtotal * coupon.discountValue) / 100);
	} else {
		discount = Math.round(coupon.discountValue);
	}

	discount = Math.min(subtotal, Math.max(0, discount));

	return { coupon, discount };
}

export async function createServerValidatedOrder(params: {
	customerId: string | null;
	customerDetails: CustomerDetails;
	requestedItems: Array<{ productId: string; quantity: number }>;
	couponCode?: string | null;
	paymentMethod: PaymentMethod;
}): Promise<Order> {
	const db = getAdminDb();
	const settings = await getStoreSettings();
	const now = Date.now();
	const orderId = generateOrderCode();

	// Consolidate duplicate product IDs from cart
	const quantityMap = new Map<string, number>();
	for (const item of params.requestedItems) {
		const prev = quantityMap.get(item.productId) ?? 0;
		quantityMap.set(item.productId, prev + item.quantity);
	}

	const uniqueIds = Array.from(quantityMap.keys());
	if (uniqueIds.length === 0) {
		throw new Error('No products specified in order');
	}

	const orderRef = db.collection('orders').doc(orderId);

	const createdOrder = await db.runTransaction(async (tx) => {
		const productRefs = uniqueIds.map((id) => db.collection('products').doc(id));
		const productSnaps = await tx.getAll(...productRefs);

		const orderItems: OrderItem[] = [];
		let subtotal = 0;

		for (let i = 0; i < productSnaps.length; i++) {
			const snap = productSnaps[i];
			const productId = uniqueIds[i];
			const requestedQty = quantityMap.get(productId) ?? 0;

			if (!snap.exists) {
				throw new Error(`Product "${productId}" is no longer available`);
			}

			const p = snap.data()!;
			if (!p.active) {
				throw new Error(`"${p.name}" is currently unavailable`);
			}

			const availableStock = Number(p.stock ?? 0);
			if (requestedQty <= 0 || availableStock < requestedQty) {
				throw new Error(
					`Insufficient stock for "${p.name}" (${p.weight}). Available: ${availableStock}`
				);
			}

			const unitPrice = Number(p.price);
			if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
				throw new Error(`Invalid price configuration for "${p.name}"`);
			}

			const lineTotal = Math.round(unitPrice * requestedQty * 100) / 100;
			subtotal += lineTotal;

			orderItems.push({
				productId,
				name: String(p.name),
				slug: String(p.slug ?? productId),
				flavour: String(p.flavour ?? ''),
				weight: String(p.weight ?? ''),
				unitPrice,
				quantity: requestedQty,
				lineTotal,
				image: Array.isArray(p.images) && p.images[0] ? String(p.images[0]) : ''
			});
		}

		// Re-evaluate coupon inside transaction window via pre-fetched helper
		let discount = 0;
		let appliedCouponCode: string | null = null;
		if (params.couponCode?.trim()) {
			const couponEval = await evaluateCoupon(params.couponCode, subtotal);
			if (couponEval.error) {
				throw new Error(couponEval.error);
			}
			discount = couponEval.discount;
			appliedCouponCode = couponEval.coupon?.code ?? null;
		}

		const discountedSubtotal = Math.max(0, subtotal - discount);
		const isPickup = params.customerDetails.deliveryType === 'PICKUP';
		const shippingCharge = isPickup ? 0 : computeShippingCharge(discountedSubtotal, settings);
		const total = Math.round((discountedSubtotal + shippingCharge) * 100) / 100;

		// Atomically reserve stock
		for (let i = 0; i < productSnaps.length; i++) {
			const snap = productSnaps[i];
			const productId = uniqueIds[i];
			const requestedQty = quantityMap.get(productId) ?? 0;
			const currentStock = Number(snap.data()!.stock ?? 0);

			tx.update(snap.ref, {
				stock: currentStock - requestedQty,
				updatedAt: now
			});
		}

		const initialStatus: OrderStatus = 'NEW';
		const invoiceNumber = generateInvoiceNumber(now);
		const orderData: Order = {
			id: orderId,
			orderId,
			source: 'WEBSITE',
			customerId: params.customerId,
			customerDetails: params.customerDetails,
			items: orderItems,
			subtotal,
			shippingCharge,
			discount,
			couponCode: appliedCouponCode,
			total,
			amountPaid: 0,
			paymentMethod: params.paymentMethod,
			paymentStatus: 'PENDING',
			orderStatus: initialStatus,
			invoiceNumber,
			invoiceDate: now,
			statusHistory: [
				{
					status: initialStatus,
					note:
						params.paymentMethod === 'WHATSAPP'
							? 'Order created via WhatsApp checkout (awaiting confirmation)'
							: 'Order created (awaiting payment verification)',
					updatedAt: now
				}
			],
			createdAt: now,
			updatedAt: now
		};

		tx.set(orderRef, orderData);
		return orderData;
	});

	return createdOrder;
}

export async function restoreOrderStock(orderId: string): Promise<void> {
	const db = getAdminDb();
	await db.runTransaction(async (tx) => {
		const orderRef = db.collection('orders').doc(orderId);
		const orderSnap = await tx.get(orderRef);
		if (!orderSnap.exists) return;

		const order = orderSnap.data() as Order & { stockRestored?: boolean };
		if (order.stockRestored) return;

		// Aggregate quantities by valid productId and perform all Firestore reads BEFORE any writes
		const qtyByProduct = new Map<string, number>();
		for (const item of order.items ?? []) {
			const pid = typeof item.productId === 'string' ? item.productId.trim() : '';
			const qty = Number(item.quantity ?? 0);
			if (!pid || pid.includes('/') || !Number.isFinite(qty) || qty <= 0) continue;
			qtyByProduct.set(pid, (qtyByProduct.get(pid) ?? 0) + qty);
		}

		const productIds = Array.from(qtyByProduct.keys());
		const prodRefs = productIds.map((pid) => db.collection('products').doc(pid));
		const prodSnaps = prodRefs.length > 0 ? await tx.getAll(...prodRefs) : [];

		const now = Date.now();
		for (let i = 0; i < prodSnaps.length; i++) {
			const prodSnap = prodSnaps[i];
			if (!prodSnap.exists) continue;
			const currentStock = Number(prodSnap.data()?.stock ?? 0);
			const restoreQty = qtyByProduct.get(productIds[i]) ?? 0;
			if (restoreQty <= 0) continue;
			tx.update(prodSnap.ref, {
				stock: currentStock + restoreQty,
				updatedAt: now
			});
		}

		tx.update(orderRef, { stockRestored: true, updatedAt: now });
	});
}

export async function createManualAdminOrder(params: {
	adminEmail: string;
	customerId: string | null;
	customerDetails: CustomerDetails;
	requestedItems: Array<{ productId: string; quantity: number }>;
	discount: number;
	shippingCharge: number;
	paymentMethod: PaymentMethod;
	paymentStatus: PaymentStatus;
	amountPaid?: number;
	orderStatus: OrderStatus;
	note?: string;
}): Promise<Order> {
	const db = getAdminDb();
	const now = Date.now();
	const orderId = generateOrderCode();
	const invoiceNumber = generateInvoiceNumber(now);

	const quantityMap = new Map<string, number>();
	for (const item of params.requestedItems) {
		const prev = quantityMap.get(item.productId) ?? 0;
		quantityMap.set(item.productId, prev + item.quantity);
	}

	const uniqueIds = Array.from(quantityMap.keys());
	if (uniqueIds.length === 0) {
		throw new Error('Select at least one product');
	}

	const orderRef = db.collection('orders').doc(orderId);

	return db.runTransaction(async (tx) => {
		const productRefs = uniqueIds.map((id) => db.collection('products').doc(id));
		const productSnaps = await tx.getAll(...productRefs);

		const orderItems: OrderItem[] = [];
		let subtotal = 0;

		for (let i = 0; i < productSnaps.length; i++) {
			const snap = productSnaps[i];
			const productId = uniqueIds[i];
			const requestedQty = quantityMap.get(productId) ?? 0;

			if (!snap.exists) {
				throw new Error(`Product "${productId}" was not found in Firestore.`);
			}

			const p = snap.data()!;
			const availableStock = Number(p.stock ?? 0);
			if (requestedQty <= 0 || availableStock < requestedQty) {
				throw new Error(
					`Insufficient stock for "${p.name}" (${p.weight}). Available: ${availableStock}`
				);
			}

			const unitPrice = Number(p.price);
			if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
				throw new Error(`Invalid Firestore price for "${p.name}"`);
			}

			const lineTotal = Math.round(unitPrice * requestedQty * 100) / 100;
			subtotal += lineTotal;

			orderItems.push({
				productId,
				name: String(p.name),
				slug: String(p.slug ?? productId),
				flavour: String(p.flavour ?? ''),
				weight: String(p.weight ?? ''),
				unitPrice,
				quantity: requestedQty,
				lineTotal,
				image: Array.isArray(p.images) && p.images[0] ? String(p.images[0]) : ''
			});
		}

		const safeDiscount = Math.min(subtotal, Math.max(0, Math.round(params.discount * 100) / 100));
		const safeShipping = Math.max(0, Math.round(params.shippingCharge * 100) / 100);
		const total = Math.round(Math.max(0, subtotal - safeDiscount + safeShipping) * 100) / 100;

		let computedPaid = 0;
		if (params.paymentStatus === 'PAID') {
			computedPaid = total;
		} else if (params.paymentStatus === 'PARTIALLY_PAID') {
			computedPaid = Math.min(total, Math.max(0, Number(params.amountPaid ?? 0)));
		}

		for (let i = 0; i < productSnaps.length; i++) {
			const snap = productSnaps[i];
			const productId = uniqueIds[i];
			const requestedQty = quantityMap.get(productId) ?? 0;
			const currentStock = Number(snap.data()!.stock ?? 0);
			tx.update(snap.ref, {
				stock: currentStock - requestedQty,
				updatedAt: now
			});
		}

		const orderData: Order = {
			id: orderId,
			orderId,
			source: 'WHATSAPP',
			customerId: params.customerId,
			customerDetails: params.customerDetails,
			items: orderItems,
			subtotal,
			shippingCharge: safeShipping,
			discount: safeDiscount,
			couponCode: null,
			total,
			amountPaid: computedPaid,
			paymentMethod: params.paymentMethod,
			paymentStatus: params.paymentStatus,
			orderStatus: params.orderStatus,
			invoiceNumber,
			invoiceDate: now,
			createdByAdmin: params.adminEmail,
			statusHistory: [
				{
					status: params.orderStatus,
					note:
						params.note?.trim() ||
						`Manual WhatsApp order created by ${params.adminEmail} (${invoiceNumber})`,
					updatedAt: now,
					updatedBy: params.adminEmail
				}
			],
			createdAt: now,
			updatedAt: now
		};

		tx.set(orderRef, orderData);
		return orderData;
	});
}

