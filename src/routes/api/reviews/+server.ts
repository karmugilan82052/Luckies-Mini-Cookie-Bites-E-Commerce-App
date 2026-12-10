import { json, type RequestHandler } from '@sveltejs/kit';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireUser } from '#lib/server/auth';
import { invalidateCatalogueCache } from '#lib/server/catalogue';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { reviewInputSchema } from '#lib/validation/schemas';

export const POST: RequestHandler = async ({ request, locals, getClientAddress }) => {
	const user = requireUser(locals);
	const ip = getRateLimitIp(request, getClientAddress);
	const rl = checkRateLimit(`reviews:${user.uid}:${ip}`, 8, 60_000);
	if (!rl.allowed) {
		return json({ error: 'Too many review submissions. Try again shortly.' }, { status: 429 });
	}

	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Database is not configured yet.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = reviewInputSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid review input' },
			{ status: 400 }
		);
	}

	const db = getAdminDb();
	const prodSnap = await db.collection('products').doc(parsed.data.productId).get();
	if (!prodSnap.exists) {
		return json({ error: 'Product not found' }, { status: 404 });
	}

	// Enforce genuine buyer reviews: customer must have a paid or delivered order containing this item
	const userOrdersSnap = await db
		.collection('orders')
		.where('customerId', '==', user.uid)
		.get();

	const hasPurchasedProduct = userOrdersSnap.docs.some((doc) => {
		const order = doc.data();
		const qualifies = order.paymentStatus === 'PAID' || order.orderStatus === 'DELIVERED';
		const containsItem =
			Array.isArray(order.items) &&
			order.items.some((item: { productId?: string }) => item.productId === parsed.data.productId);
		return qualifies && containsItem;
	});

	if (!hasPurchasedProduct && !user.admin) {
		return json(
			{ error: 'Verified reviews can only be posted after purchasing this item.' },
			{ status: 403 }
		);
	}

	const reviewRef = db.collection('reviews').doc();
	const reviewData = {
		productId: parsed.data.productId,
		customerId: user.uid,
		customerName: user.name || 'Customer',
		rating: parsed.data.rating,
		comment: parsed.data.comment,
		verified: true,
		createdAt: Date.now()
	};

	await reviewRef.set(reviewData);
	invalidateCatalogueCache();
	return json({ id: reviewRef.id, review: reviewData }, { status: 201 });
};

