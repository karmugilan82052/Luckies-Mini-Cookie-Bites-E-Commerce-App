import type { PageServerLoad } from './$types';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { getAdminOrdersCached, getAdminUsersCached } from '#lib/server/admin-data';
import type { Order } from '#lib/types';

export interface CustomerDirectoryEntry {
	key: string;
	isGuest: boolean;
	uid: string | null;
	name: string;
	email: string;
	phone: string;
	role?: string;
	addressCount: number;
	orderCount: number;
	totalSpent: number;
	orders: Order[];
}

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user?.admin || !isFirebaseAdminConfigured()) {
		return { customers: [] as CustomerDirectoryEntry[] };
	}

	const [users, orders] = await Promise.all([
		getAdminUsersCached(),
		getAdminOrdersCached()
	]);

	const registered: CustomerDirectoryEntry[] = users.map((user) => {
		const userOrders = orders.filter((o) => o.customerId === user.uid);
		const totalSpent = userOrders
			.filter((o) => o.paymentStatus === 'PAID')
			.reduce((s, o) => s + Number(o.total || 0), 0);

		return {
			key: `reg:${user.uid}`,
			isGuest: false,
			uid: user.uid,
			name: user.name,
			email: user.email,
			phone: user.phone,
			role: user.role,
			addressCount: (user.addresses ?? []).length,
			orderCount: userOrders.length,
			totalSpent,
			orders: userOrders
		};
	});

	// Aggregate Guest WhatsApp / Website orders (customerId === null) by normalized mobile
	const guestMap = new Map<string, Order[]>();
	for (const ord of orders) {
		if (ord.customerId) continue;
		const phoneKey = ord.customerDetails.phone.replace(/\D/g, '').slice(-10) || ord.orderId;
		const list = guestMap.get(phoneKey) ?? [];
		list.push(ord);
		guestMap.set(phoneKey, list);
	}

	const guests: CustomerDirectoryEntry[] = Array.from(guestMap.entries()).map(
		([phoneKey, guestOrders]) => {
			const latest = guestOrders[0];
			const totalSpent = guestOrders
				.filter((o) => o.paymentStatus === 'PAID')
				.reduce((s, o) => s + Number(o.total || 0), 0);

			return {
				key: `guest:${phoneKey}`,
				isGuest: true,
				uid: null,
				name: latest.customerDetails.name,
				email: latest.customerDetails.email || '',
				phone: latest.customerDetails.phone,
				addressCount: latest.customerDetails.address ? 1 : 0,
				orderCount: guestOrders.length,
				totalSpent,
				orders: guestOrders
			};
		}
	);

	return {
		customers: [...registered, ...guests].sort((a, b) => b.orderCount - a.orderCount)
	};
};
