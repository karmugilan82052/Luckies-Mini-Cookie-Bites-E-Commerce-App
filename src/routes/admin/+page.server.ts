import type { PageServerLoad } from './$types';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { getAdminOrdersCached, getAdminProductsCached } from '#lib/server/admin-data';
import type { Order, Product } from '#lib/types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user?.admin || !isFirebaseAdminConfigured()) {
		return {
			configured: isFirebaseAdminConfigured(),
			needsSeed: false,
			stats: {
				totalOrders: 0,
				verifiedRevenue: 0,
				averageOrderValue: 0,
				pendingOrders: 0,
				completedOrders: 0,
				totalProducts: 0,
				lowStockCount: 0,
				razorpayPaidCount: 0,
				whatsappCount: 0
			},
			pipeline: {
				NEW: 0,
				CONFIRMED: 0,
				PREPARING: 0,
				DISPATCHED: 0,
				DELIVERED: 0,
				CANCELLED: 0,
				REFUND: 0
			},
			last7Days: [] as Array<{ date: string; label: string; revenue: number; count: number }>,
			needsActionOrders: [] as Order[],
			lowStockProducts: [] as Product[],
			recentOrders: [] as Order[]
		};
	}

	const [products, orders] = await Promise.all([
		getAdminProductsCached(),
		getAdminOrdersCached()
	]);

	const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID');
	const verifiedRevenue = paidOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
	const averageOrderValue =
		paidOrders.length > 0 ? Math.round(verifiedRevenue / paidOrders.length) : 0;

	const pipeline = {
		NEW: 0,
		CONFIRMED: 0,
		PREPARING: 0,
		DISPATCHED: 0,
		DELIVERED: 0,
		CANCELLED: 0,
		REFUND: 0
	};

	for (const o of orders) {
		if (o.orderStatus in pipeline) {
			pipeline[o.orderStatus] += 1;
		}
	}

	const pendingOrders =
		pipeline.NEW + pipeline.CONFIRMED + pipeline.PREPARING + pipeline.DISPATCHED;
	const completedOrders = pipeline.DELIVERED;
	const lowStockProducts = products
		.filter((p) => Number(p.stock ?? 0) <= 5)
		.sort((a, b) => a.stock - b.stock);

	// 7-day trend from verified paid orders
	const dayMap = new Map<string, { date: string; label: string; revenue: number; count: number }>();
	for (let i = 6; i >= 0; i--) {
		const dt = new Date(Date.now() - i * 86400 * 1000);
		const key = dt.toISOString().slice(0, 10);
		const label = dt.toLocaleDateString('en-IN', { weekday: 'short' });
		dayMap.set(key, { date: key, label, revenue: 0, count: 0 });
	}
	for (const o of paidOrders) {
		const key = new Date(o.createdAt).toISOString().slice(0, 10);
		const bucket = dayMap.get(key);
		if (bucket) {
			bucket.revenue += Number(o.total || 0);
			bucket.count += 1;
		}
	}

	return {
		configured: true,
		needsSeed: products.length === 0,
		stats: {
			totalOrders: orders.length,
			verifiedRevenue,
			averageOrderValue,
			pendingOrders,
			completedOrders,
			totalProducts: products.length,
			lowStockCount: lowStockProducts.length,
			razorpayPaidCount: paidOrders.filter((o) => o.paymentMethod === 'RAZORPAY').length,
			whatsappCount: orders.filter((o) => o.paymentMethod === 'WHATSAPP').length
		},
		pipeline,
		last7Days: Array.from(dayMap.values()),
		needsActionOrders: orders.filter((o) => o.orderStatus === 'NEW').slice(0, 5),
		lowStockProducts: lowStockProducts.slice(0, 8),
		recentOrders: orders.slice(0, 8)
	};
};
