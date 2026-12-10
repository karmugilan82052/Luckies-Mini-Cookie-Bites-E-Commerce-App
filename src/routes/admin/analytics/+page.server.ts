import type { PageServerLoad } from './$types';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { getAdminOrdersCached } from '#lib/server/admin-data';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user?.admin || !isFirebaseAdminConfigured()) {
		return {
			dailySales30: [],
			monthlySales: [],
			popularProducts: [],
			flavourBreakdown: [],
			totals: {
				paidRevenue: 0,
				pendingWhatsApp: 0,
				refundedTotal: 0,
				paidOrderCount: 0,
				razorpayPaidRevenue: 0,
				whatsappPaidRevenue: 0
			}
		};
	}

	const orders = await getAdminOrdersCached();

	const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID');
	const paidRevenue = paidOrders.reduce((s, o) => s + Number(o.total || 0), 0);
	const razorpayPaidRevenue = paidOrders
		.filter((o) => o.paymentMethod === 'RAZORPAY')
		.reduce((s, o) => s + Number(o.total || 0), 0);
	const whatsappPaidRevenue = paidOrders
		.filter((o) => o.paymentMethod === 'WHATSAPP')
		.reduce((s, o) => s + Number(o.total || 0), 0);

	const pendingWhatsApp = orders
		.filter((o) => o.paymentMethod === 'WHATSAPP' && o.paymentStatus === 'PENDING')
		.reduce((s, o) => s + Number(o.total || 0), 0);
	const refundedTotal = orders
		.filter((o) => o.paymentStatus === 'REFUNDED')
		.reduce((s, o) => s + Number(o.refundAmount ?? o.total ?? 0), 0);

	// Daily sales (last 30 days)
	const dailyMap = new Map<string, { date: string; revenue: number; count: number }>();
	for (let i = 29; i >= 0; i--) {
		const d = new Date(Date.now() - i * 86400 * 1000);
		const key = d.toISOString().slice(0, 10);
		dailyMap.set(key, { date: key, revenue: 0, count: 0 });
	}
	for (const o of paidOrders) {
		const key = new Date(o.createdAt).toISOString().slice(0, 10);
		const entry = dailyMap.get(key);
		if (entry) {
			entry.revenue += Number(o.total || 0);
			entry.count += 1;
		}
	}

	// Monthly sales
	const monthlyMap = new Map<string, { month: string; revenue: number; count: number }>();
	for (const o of paidOrders) {
		const key = new Date(o.createdAt).toISOString().slice(0, 7);
		const prev = monthlyMap.get(key) ?? { month: key, revenue: 0, count: 0 };
		prev.revenue += Number(o.total || 0);
		prev.count += 1;
		monthlyMap.set(key, prev);
	}

	// Popular products & flavour breakdown
	const productMap = new Map<
		string,
		{ name: string; flavour: string; weight: string; units: number; revenue: number }
	>();
	const flavourMap = new Map<string, { flavour: string; units: number; revenue: number }>();

	for (const o of paidOrders) {
		for (const item of o.items ?? []) {
			const prev = productMap.get(item.productId) ?? {
				name: item.name,
				flavour: item.flavour,
				weight: item.weight,
				units: 0,
				revenue: 0
			};
			prev.units += Number(item.quantity || 0);
			prev.revenue += Number(item.lineTotal || 0);
			productMap.set(item.productId, prev);

			const flavKey = item.flavour || 'Other';
			const flavPrev = flavourMap.get(flavKey) ?? { flavour: flavKey, units: 0, revenue: 0 };
			flavPrev.units += Number(item.quantity || 0);
			flavPrev.revenue += Number(item.lineTotal || 0);
			flavourMap.set(flavKey, flavPrev);
		}
	}

	return {
		dailySales30: Array.from(dailyMap.values()),
		monthlySales: Array.from(monthlyMap.values()).sort((a, b) => b.month.localeCompare(a.month)),
		popularProducts: Array.from(productMap.values())
			.sort((a, b) => b.units - a.units)
			.slice(0, 10),
		flavourBreakdown: Array.from(flavourMap.values()).sort((a, b) => b.revenue - a.revenue),
		totals: {
			paidRevenue,
			pendingWhatsApp,
			refundedTotal,
			paidOrderCount: paidOrders.length,
			razorpayPaidRevenue,
			whatsappPaidRevenue
		}
	};
};
