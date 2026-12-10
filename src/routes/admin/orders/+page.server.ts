import type { PageServerLoad } from './$types';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { getAdminOrdersCached } from '#lib/server/admin-data';
import { generateOrderViewToken } from '#lib/server/order-token';
import type { Order } from '#lib/types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user?.admin || !isFirebaseAdminConfigured()) {
		return {
			orders: [] as Order[],
			invoiceTokens: {} as Record<string, string>
		};
	}

	const orders = (await getAdminOrdersCached()).slice(0, 300);

	const invoiceTokens: Record<string, string> = {};
	for (const ord of orders) {
		invoiceTokens[ord.orderId] = generateOrderViewToken(ord.orderId, 'invoice');
	}

	return {
		orders,
		invoiceTokens
	};
};
