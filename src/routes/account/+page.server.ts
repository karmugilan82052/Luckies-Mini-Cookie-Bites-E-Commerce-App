import type { PageServerLoad } from './$types';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import type { Order, UserProfile } from '#lib/types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user || !isFirebaseAdminConfigured()) {
		return {
			profile: null,
			orders: [] as Order[]
		};
	}

	const db = getAdminDb();
	const [userSnap, ordersSnap] = await Promise.all([
		db.collection('users').doc(locals.user.uid).get(),
		db.collection('orders').where('customerId', '==', locals.user.uid).get()
	]);

	const profile = userSnap.exists ? (userSnap.data() as UserProfile) : null;
	const orders = ordersSnap.docs
		.map((d) => d.data() as Order)
		.sort((a, b) => b.createdAt - a.createdAt)
		.slice(0, 50);

	return {
		profile,
		orders
	};
};

