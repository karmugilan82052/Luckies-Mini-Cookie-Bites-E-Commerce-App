import { BRAND } from '#lib/config/brand';
import type { OrderStatus, PaymentStatus } from '#lib/types';

export function formatINR(amount: number): string {
	return `${BRAND.currencySymbol}${Number(amount || 0).toLocaleString('en-IN', {
		minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
		maximumFractionDigits: 2
	})}`;
}

export function formatDate(timestamp: number): string {
	if (!timestamp) return '—';
	return new Intl.DateTimeFormat('en-IN', {
		dateStyle: 'medium',
		timeStyle: 'short'
	}).format(new Date(timestamp));
}

export function slugify(text: string): string {
	return text
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9\s-]/g, '')
		.replace(/\s+/g, '-')
		.replace(/-+/g, '-');
}

export function getOrderStatusBadgeClass(status: OrderStatus): string {
	switch (status) {
		case 'NEW':
			return 'bg-amber-100 text-amber-900 border-amber-200';
		case 'CONFIRMED':
			return 'bg-sky-100 text-sky-900 border-sky-200';
		case 'PREPARING':
			return 'bg-purple-100 text-purple-900 border-purple-200';
		case 'DISPATCHED':
			return 'bg-indigo-100 text-indigo-900 border-indigo-200';
		case 'DELIVERED':
			return 'bg-emerald-100 text-emerald-900 border-emerald-200';
		case 'CANCELLED':
			return 'bg-rose-100 text-rose-900 border-rose-200';
		case 'REFUND':
			return 'bg-stone-200 text-stone-800 border-stone-300';
	}
}

export function getPaymentStatusBadgeClass(status: PaymentStatus): string {
	switch (status) {
		case 'PAID':
			return 'bg-emerald-100 text-emerald-900 border-emerald-200';
		case 'PARTIALLY_PAID':
			return 'bg-sky-100 text-sky-900 border-sky-200';
		case 'PENDING':
			return 'bg-amber-100 text-amber-900 border-amber-200';
		case 'FAILED':
			return 'bg-rose-100 text-rose-900 border-rose-200';
		case 'REFUND_PENDING':
			return 'bg-orange-100 text-orange-900 border-orange-200';
		case 'REFUNDED':
			return 'bg-stone-200 text-stone-800 border-stone-300';
	}
}

export function getFlavourAccent(flavour: string): {
	bg: string;
	accent: string;
	label: string;
} {
	const key = flavour.toLowerCase();
	if (key.includes('pista')) {
		return { bg: '#E9EFE1', accent: '#6B8A47', label: 'Pistachio Craft' };
	}
	if (key.includes('badam') || key.includes('almond')) {
		return { bg: '#F4EAE0', accent: '#B8834B', label: 'Roasted Almond' };
	}
	if (key.includes('red velvet')) {
		return { bg: '#F5E3E7', accent: '#8E1D33', label: 'Velvet Cocoa' };
	}
	if (key.includes('coffee')) {
		return { bg: '#EDE4DC', accent: '#5D4037', label: 'Espresso Roast' };
	}
	if (key.includes('nutella')) {
		return { bg: '#ECE2DB', accent: '#4E2A1E', label: 'Hazelnut Cocoa' };
	}
	if (key.includes('chocolate')) {
		return { bg: '#EAE0DC', accent: '#42261E', label: 'Rich Cocoa' };
	}
	return { bg: '#F5EDE0', accent: '#5C1626', label: 'Artisan Batch' };
}

