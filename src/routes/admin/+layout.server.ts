import { error, redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { getAdminOrdersCached, getAdminProductsCached } from '#lib/server/admin-data';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	if (!locals.user) {
		throw redirect(303, `/account?next=${encodeURIComponent(url.pathname)}`);
	}

	if (!locals.user.admin) {
		throw error(404, 'Page not found');
	}

	if (!isFirebaseAdminConfigured()) {
		return {
			user: locals.user,
			authorized: true,
			badges: {
				newOrders: 0,
				pendingOrders: 0,
				lowStock: 0
			}
		};
	}

	try {
		const [orders, products] = await Promise.all([
			getAdminOrdersCached(),
			getAdminProductsCached()
		]);

		const newOrders = orders.filter((o) => o.orderStatus === 'NEW').length;
		const pendingOrders = orders.filter((o) =>
			['NEW', 'CONFIRMED', 'PREPARING', 'DISPATCHED'].includes(o.orderStatus)
		).length;
		const lowStock = products.filter((p) => Number(p.stock ?? 0) <= 5).length;

		return {
			user: locals.user,
			authorized: true,
			badges: {
				newOrders,
				pendingOrders,
				lowStock
			}
		};
	} catch {
		return {
			user: locals.user,
			authorized: true,
			badges: { newOrders: 0, pendingOrders: 0, lowStock: 0 }
		};
	}
};
