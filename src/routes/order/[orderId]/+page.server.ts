import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { verifyOrderViewToken } from '#lib/server/order-token';
import type { Order } from '#lib/types';

export const load: PageServerLoad = async ({ params, url, locals }) => {
	if (!isFirebaseAdminConfigured()) {
		throw error(503, 'Database is not configured yet.');
	}

	const db = getAdminDb();
	const snap = await db.collection('orders').doc(params.orderId).get();
	if (!snap.exists) {
		throw error(404, 'Order not found');
	}

	const order = snap.data() as Order;
	const token = url.searchParams.get('token');

	const isOwner = Boolean(locals.user && order.customerId && locals.user.uid === order.customerId);
	const isAdmin = Boolean(locals.user?.admin);
	const hasValidToken = verifyOrderViewToken(order.orderId, token);

	if (!isOwner && !isAdmin && !hasValidToken) {
		throw error(403, 'You are not authorized to view this order. Please sign in or use your order link.');
	}

	return { order };
};

