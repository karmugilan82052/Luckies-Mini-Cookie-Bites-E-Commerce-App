<script lang="ts">
	import { page } from '$app/state';
	import { invalidateAll } from '$app/navigation';
	import {
		AlertTriangle,
		ArrowRight,
		Download,
		Eye,
		FilePlus2,
		FileText,
		Link2,
		MessageCircle,
		Printer,
		RotateCcw,
		Search,
		Trash2,
		X
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { toast } from '#lib/stores/toast.svelte';
	import {
		formatDate,
		formatINR,
		getOrderStatusBadgeClass,
		getPaymentStatusBadgeClass
	} from '#lib/utils/format';
	import type { Order, OrderStatus, PaymentMethod, PaymentStatus } from '#lib/types';

	let { data }: PageProps = $props();

	let search = $state('');
	let statusFilter = $state<'ALL' | OrderStatus>('ALL');
	let sourceFilter = $state<'ALL' | 'WEBSITE' | 'WHATSAPP'>('ALL');
	let paymentFilter = $state('ALL');
	let methodFilter = $state('ALL');

	let selectedOrder = $state<Order | null>(null);
	let newStatus = $state<OrderStatus>('NEW');
	let newPaymentStatus = $state<PaymentStatus>('PENDING');
	let newPaymentMethod = $state<PaymentMethod>('WHATSAPP');
	let editDiscount = $state(0);
	let editShipping = $state(0);
	let editAmountPaid = $state(0);
	let statusNote = $state('');
	let refundAmountInput = $state<string>('');
	let linkEmailInput = $state('');

	let busy = $state(false);
	let advancingId = $state<string | null>(null);
	let deleteTarget = $state<(Order & { stockRestored?: boolean }) | null>(null);
	let restoreStockOnDelete = $state(true);
	let deletingOrder = $state(false);

	const orderStatuses: OrderStatus[] = [
		'NEW',
		'CONFIRMED',
		'PREPARING',
		'DISPATCHED',
		'DELIVERED',
		'CANCELLED',
		'REFUND'
	];

	const paymentStatuses: PaymentStatus[] = [
		'PENDING',
		'PAID',
		'PARTIALLY_PAID',
		'FAILED',
		'REFUND_PENDING',
		'REFUNDED'
	];

	const nextStageMap: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
		NEW: { next: 'CONFIRMED', label: 'Confirm' },
		CONFIRMED: { next: 'PREPARING', label: 'Prepare' },
		PREPARING: { next: 'DISPATCHED', label: 'Dispatch' },
		DISPATCHED: { next: 'DELIVERED', label: 'Deliver' }
	};

	function getOrderSource(o: Order): 'WEBSITE' | 'WHATSAPP' {
		if (o.source === 'WHATSAPP' || o.source === 'WEBSITE') return o.source;
		return o.paymentMethod === 'WHATSAPP' && o.createdByAdmin ? 'WHATSAPP' : 'WEBSITE';
	}

	let statusCounts = $derived.by(() => {
		const counts: Record<string, number> = { ALL: data.orders.length };
		for (const st of orderStatuses) counts[st] = 0;
		for (const o of data.orders) counts[o.orderStatus] = (counts[o.orderStatus] ?? 0) + 1;
		return counts;
	});

	let filteredOrders = $derived(
		data.orders.filter((o) => {
			if (statusFilter !== 'ALL' && o.orderStatus !== statusFilter) return false;
			if (sourceFilter !== 'ALL' && getOrderSource(o) !== sourceFilter) return false;
			if (paymentFilter !== 'ALL' && o.paymentStatus !== paymentFilter) return false;
			if (methodFilter !== 'ALL' && o.paymentMethod !== methodFilter) return false;
			const q = search.trim().toLowerCase();
			if (q) {
				const text = `${o.orderId} ${o.invoiceNumber ?? ''} ${o.customerDetails.name} ${o.customerDetails.phone} ${o.customerDetails.email}`.toLowerCase();
				if (!text.includes(q)) return false;
			}
			return true;
		})
	);

	function openOrderModal(order: Order) {
		selectedOrder = order;
		newStatus = order.orderStatus;
		newPaymentStatus = order.paymentStatus;
		newPaymentMethod = order.paymentMethod;
		editDiscount = Number(order.discount ?? 0);
		editShipping = Number(order.shippingCharge ?? 0);
		editAmountPaid = Number(order.amountPaid ?? 0);
		statusNote = '';
		linkEmailInput = '';
		refundAmountInput = String(order.total);
	}

	function openDeleteModal(order: Order & { stockRestored?: boolean }) {
		deleteTarget = order;
		restoreStockOnDelete =
			!order.stockRestored && order.orderStatus !== 'CANCELLED' && order.orderStatus !== 'REFUND';
	}

	async function confirmDeleteOrder() {
		if (!deleteTarget) return;
		deletingOrder = true;
		try {
			const res = await fetch(`/api/admin/orders/${deleteTarget.orderId}`, {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ restoreStock: restoreStockOnDelete })
			});
			const payload = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(payload.error || 'Could not delete order');
			toast.success(`Deleted order ${deleteTarget.orderId}`);
			if (selectedOrder?.orderId === deleteTarget.orderId) {
				selectedOrder = null;
			}
			deleteTarget = null;
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Delete failed');
		} finally {
			deletingOrder = false;
		}
	}

	function getInvoiceUrl(orderId: string): string {
		const token = data.invoiceTokens[orderId] ?? '';
		const origin = page.url.origin;
		return `${origin}/api/invoices/${orderId}?token=${encodeURIComponent(token)}`;
	}

	function getCustomerWhatsAppInvoiceUrl(order: Order, status: OrderStatus): string {
		const digits = order.customerDetails.phone.replace(/\D/g, '').slice(-10);
		const invoiceUrl = getInvoiceUrl(order.orderId);
		const lines = [
			`Hello *${order.customerDetails.name}*,`,
			`Here is your update from *${BRAND.name}*:`,
			`*Order ID:* ${order.orderId}`,
			order.invoiceNumber ? `*Invoice No:* ${order.invoiceNumber}` : '',
			`*Order Status:* ${status}`,
			`*Payment:* ${order.paymentMethod} (${newPaymentStatus})`,
			`*Total:* ${formatINR(order.total)}`,
			statusNote.trim() ? `*Note:* ${statusNote.trim()}` : '',
			`*Download PDF Invoice:* ${invoiceUrl}`
		].filter(Boolean);
		return `https://wa.me/91${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
	}

	async function quickAdvance(order: Order) {
		const step = nextStageMap[order.orderStatus];
		if (!step) return;
		advancingId = order.orderId;
		try {
			const res = await fetch(`/api/admin/orders/${order.orderId}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ orderStatus: step.next })
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Update failed');
			toast.success(`${order.orderId} → ${step.next}`);
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Status update failed');
		} finally {
			advancingId = null;
		}
	}

	async function updateOrder() {
		if (!selectedOrder) return;
		busy = true;
		try {
			const res = await fetch(`/api/admin/orders/${selectedOrder.orderId}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					orderStatus: newStatus,
					paymentStatus: newPaymentStatus,
					paymentMethod: newPaymentMethod,
					discount: Number(editDiscount),
					shippingCharge: Number(editShipping),
					amountPaid: newPaymentStatus === 'PARTIALLY_PAID' ? Number(editAmountPaid) : undefined,
					note: statusNote.trim() || undefined
				})
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Update failed');
			toast.success(`Order ${selectedOrder.orderId} updated`);
			selectedOrder = null;
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Update failed');
		} finally {
			busy = false;
		}
	}

	async function generateInvoiceNow(orderId: string) {
		busy = true;
		try {
			const res = await fetch(`/api/admin/orders/${orderId}/generate-invoice`, {
				method: 'POST'
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Invoice generation failed');
			toast.success(`Invoice ${payload.invoiceNumber} generated`);
			await invalidateAll();
			if (selectedOrder?.orderId === orderId) {
				selectedOrder = {
					...selectedOrder,
					invoiceNumber: payload.invoiceNumber
				};
			}
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Invoice generation failed');
		} finally {
			busy = false;
		}
	}

	async function linkGuestOrder() {
		if (!selectedOrder || !linkEmailInput.trim()) return;
		busy = true;
		try {
			const res = await fetch(`/api/admin/orders/${selectedOrder.orderId}/link-customer`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ email: linkEmailInput.trim() })
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Could not link account');
			toast.success(`Linked ${selectedOrder.orderId} to ${payload.email}`);
			selectedOrder = { ...selectedOrder, customerId: payload.customerId };
			linkEmailInput = '';
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Link failed');
		} finally {
			busy = false;
		}
	}

	async function issueRefund() {
		if (!selectedOrder) return;
		const parsedAmt = Number(refundAmountInput);
		const amount =
			Number.isFinite(parsedAmt) && parsedAmt > 0 && parsedAmt <= selectedOrder.total
				? parsedAmt
				: selectedOrder.total;
		if (!confirm(`Issue refund of ${formatINR(amount)} for ${selectedOrder.orderId}?`)) {
			return;
		}
		busy = true;
		try {
			const res = await fetch(`/api/admin/orders/${selectedOrder.orderId}/refund`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					amount,
					reason: statusNote.trim() || 'Admin initiated refund'
				})
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Refund failed');
			toast.success('Refund processed and stock restored');
			selectedOrder = null;
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Refund failed');
		} finally {
			busy = false;
		}
	}

	function exportCsv() {
		const header = [
			'OrderId',
			'InvoiceNumber',
			'Source',
			'CreatedAt',
			'Customer',
			'Phone',
			'Email',
			'Fulfilment',
			'City',
			'Pincode',
			'PaymentMethod',
			'PaymentStatus',
			'OrderStatus',
			'Subtotal',
			'Discount',
			'Shipping',
			'Total'
		];
		const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
		const rows = filteredOrders.map((o) =>
			[
				o.orderId,
				o.invoiceNumber ?? '',
				getOrderSource(o),
				new Date(o.createdAt).toISOString(),
				o.customerDetails.name,
				o.customerDetails.phone,
				o.customerDetails.email,
				o.customerDetails.deliveryType ?? 'DELIVERY',
				o.customerDetails.city,
				o.customerDetails.pincode,
				o.paymentMethod,
				o.paymentStatus,
				o.orderStatus,
				o.subtotal,
				o.discount,
				o.shippingCharge,
				o.total
			]
				.map(esc)
				.join(',')
		);
		const csv = [header.join(','), ...rows].join('\n');
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `luckies-orders-${new Date().toISOString().slice(0, 10)}.csv`;
		a.click();
		URL.revokeObjectURL(url);
	}
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<div>
		<h1 class="font-serif text-3xl font-bold text-ink">Order & Billing Management</h1>
		<p class="text-sm text-muted">
			Manage Website & WhatsApp orders, generate PDF invoices, edit charges with audit logs, and issue refunds.
		</p>
	</div>
	<div class="flex flex-wrap items-center gap-2.5">
		<a
			href="/admin/orders/new"
			class="inline-flex items-center gap-2 rounded-full bg-burgundy px-5 py-2.5 text-xs font-semibold text-offwhite hover:bg-burgundy-dark"
		>
			<FilePlus2 class="h-4 w-4" />
			Create WhatsApp Order
		</a>
		<button
			type="button"
			disabled={filteredOrders.length === 0}
			onclick={exportCsv}
			class="inline-flex items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-cream disabled:opacity-45"
		>
			<Download class="h-3.5 w-3.5" />
			Export CSV ({filteredOrders.length})
		</button>
	</div>
</div>

<!-- Pipeline Tabs -->
<div class="mt-6 flex flex-wrap gap-2">
	{#each ['ALL', ...orderStatuses] as st}
		<button
			type="button"
			onclick={() => (statusFilter = st as typeof statusFilter)}
			class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors {statusFilter === st
				? 'bg-burgundy text-offwhite'
				: 'border border-border bg-white text-ink hover:bg-cream'}"
		>
			<span>{st}</span>
			<span class="rounded-full px-1.5 py-0.2 text-[10px] {statusFilter === st ? 'bg-gold text-ink' : 'bg-cream text-muted'}">
				{statusCounts[st] ?? 0}
			</span>
		</button>
	{/each}
</div>

<div class="mt-4 rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
	<div class="grid gap-3 md:grid-cols-12">
		<div class="relative md:col-span-5">
			<Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
			<input
				type="search"
				bind:value={search}
				placeholder="Search Order ID, Invoice No, name, mobile..."
				class="w-full rounded-xl border border-border bg-offwhite py-2 pr-4 pl-10 text-sm"
			/>
		</div>
		<div class="md:col-span-2">
			<select
				bind:value={sourceFilter}
				aria-label="Filter by order source"
				class="w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			>
				<option value="ALL">All Sources</option>
				<option value="WEBSITE">WEBSITE</option>
				<option value="WHATSAPP">WHATSAPP</option>
			</select>
		</div>
		<div class="md:col-span-3">
			<select
				bind:value={paymentFilter}
				aria-label="Filter by payment status"
				class="w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			>
				<option value="ALL">All Payment Statuses</option>
				{#each paymentStatuses as pst}
					<option value={pst}>{pst}</option>
				{/each}
			</select>
		</div>
		<div class="md:col-span-2">
			<select
				bind:value={methodFilter}
				aria-label="Filter by payment method"
				class="w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			>
				<option value="ALL">All Methods</option>
				<option value="RAZORPAY">Razorpay</option>
				<option value="WHATSAPP">WhatsApp</option>
				<option value="UPI">UPI</option>
				<option value="CASH">Cash</option>
				<option value="BANK_TRANSFER">Bank Transfer</option>
			</select>
		</div>
	</div>

	<div class="mt-4 overflow-x-auto">
		{#if filteredOrders.length === 0}
			<p class="py-12 text-center text-sm text-muted">No orders match your filter.</p>
		{:else}
			<table class="w-full text-left text-xs">
				<thead class="border-b border-border text-muted uppercase">
					<tr>
						<th class="py-3 pr-3">Order / Invoice</th>
						<th class="py-3 pr-3">Source</th>
						<th class="py-3 pr-3">Customer</th>
						<th class="py-3 pr-3">Total</th>
						<th class="py-3 pr-3">Payment</th>
						<th class="py-3 pr-3">Status</th>
						<th class="py-3 text-right">Actions</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-border/70">
					{#each filteredOrders as order (order.orderId)}
						{@const advance = nextStageMap[order.orderStatus]}
						{@const src = getOrderSource(order)}
						<tr class="hover:bg-offwhite/60">
							<td class="py-3 pr-3">
								<p class="font-mono font-bold text-burgundy">{order.orderId}</p>
								<p class="text-[11px] text-muted">
									{order.invoiceNumber ? `${order.invoiceNumber} · ` : ''}{formatDate(order.createdAt)}
								</p>
							</td>
							<td class="py-3 pr-3">
								<span
									class="rounded-full px-2.5 py-0.5 text-[10px] font-bold {src === 'WHATSAPP'
										? 'bg-emerald-100 text-emerald-900'
										: 'bg-cream text-burgundy'}"
								>
									{src}
								</span>
							</td>
							<td class="py-3 pr-3">
								<p class="font-semibold text-ink">
									{order.customerDetails.name}
									{#if !order.customerId}
										<span class="ml-1 rounded bg-stone-100 px-1.5 py-0.2 text-[10px] text-muted">
											Guest
										</span>
									{/if}
								</p>
								<p class="text-[11px] text-muted">{order.customerDetails.phone}</p>
							</td>
							<td class="py-3 pr-3">
								<p class="font-bold text-ink">{formatINR(order.total)}</p>
								<p class="text-[11px] text-muted">
									{order.items.reduce((s, i) => s + i.quantity, 0)} items
								</p>
							</td>
							<td class="py-3 pr-3">
								<span
									class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {getPaymentStatusBadgeClass(order.paymentStatus)}"
								>
									{order.paymentMethod}: {order.paymentStatus}
								</span>
							</td>
							<td class="py-3 pr-3">
								<span
									class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {getOrderStatusBadgeClass(order.orderStatus)}"
								>
									{order.orderStatus}
								</span>
							</td>
							<td class="py-3 text-right">
								<div class="inline-flex items-center gap-1.5">
									<a
										href={getInvoiceUrl(order.orderId)}
										target="_blank"
										rel="noopener noreferrer"
										title="View PDF Invoice"
										class="rounded-lg border border-border p-1.5 text-burgundy hover:bg-cream"
									>
										<FileText class="h-3.5 w-3.5" />
									</a>
									{#if advance}
										<button
											type="button"
											disabled={advancingId === order.orderId}
											onclick={() => quickAdvance(order)}
											class="inline-flex items-center gap-1 rounded-full bg-burgundy px-2.5 py-1 text-[11px] font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
										>
											{advance.label}
											<ArrowRight class="h-3 w-3" />
										</button>
									{/if}
									<button
										type="button"
										onclick={() => openOrderModal(order)}
										class="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 font-semibold text-burgundy hover:bg-cream"
									>
										<Eye class="h-3.5 w-3.5" />
										Inspect
									</button>
									<button
										type="button"
										onclick={() => openDeleteModal(order)}
										title="Delete order {order.orderId}"
										aria-label="Delete order {order.orderId}"
										class="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-rose-800 hover:bg-rose-100"
									>
										<Trash2 class="h-3.5 w-3.5" />
										<span class="hidden xl:inline">Delete</span>
									</button>
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</div>
</div>

{#if selectedOrder}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs">
		<div class="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-border bg-white p-6 shadow-2xl sm:p-8">
			<div class="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
				<div>
					<p class="text-[10px] font-semibold uppercase tracking-widest text-gold-dark">
						{getOrderSource(selectedOrder)} Order · {selectedOrder.invoiceNumber || 'No Invoice Yet'}
					</p>
					<h2 class="font-serif text-2xl font-bold text-ink">{selectedOrder.orderId}</h2>
					<p class="text-xs text-muted">{formatDate(selectedOrder.createdAt)}</p>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<a
						href={getInvoiceUrl(selectedOrder.orderId)}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex items-center gap-1.5 rounded-full bg-cream px-3 py-1.5 text-xs font-semibold text-burgundy hover:bg-gold/30"
					>
						<FileText class="h-3.5 w-3.5" />
						PDF Invoice
					</a>
					<button
						type="button"
						disabled={busy}
						onclick={() => generateInvoiceNow(selectedOrder!.orderId)}
						class="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-ink hover:bg-cream"
					>
						Refresh Invoice
					</button>
					<button
						type="button"
						onclick={() => window.print()}
						class="print:hidden inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-ink hover:bg-cream"
					>
						<Printer class="h-3.5 w-3.5" />
						Print
					</button>
					<button
						type="button"
						onclick={() => (selectedOrder = null)}
						class="rounded-full p-1 text-muted hover:bg-cream"
					>
						<X class="h-5 w-5" />
					</button>
				</div>
			</div>

			<div class="mt-5 grid gap-4 text-xs sm:grid-cols-2">
				<div class="rounded-2xl bg-cream/50 p-4">
					<div class="flex items-center justify-between">
						<p class="font-semibold uppercase text-burgundy">Customer & Fulfilment</p>
						<span class="rounded bg-white px-2 py-0.5 text-[10px] font-bold text-burgundy">
							{selectedOrder.customerDetails.deliveryType === 'PICKUP' ? 'Store Pickup' : 'Home Delivery'}
						</span>
					</div>
					<p class="mt-2 font-bold text-ink">{selectedOrder.customerDetails.name}</p>
					<p>
						{selectedOrder.customerDetails.phone}
						{selectedOrder.customerDetails.email ? ` · ${selectedOrder.customerDetails.email}` : ''}
					</p>
					{#if selectedOrder.customerDetails.deliveryType !== 'PICKUP'}
						<p class="mt-1.5 text-muted">
							{selectedOrder.customerDetails.address}, {selectedOrder.customerDetails.city},
							{selectedOrder.customerDetails.state} - {selectedOrder.customerDetails.pincode}
						</p>
					{/if}
					{#if selectedOrder.customerDetails.notes}
						<p class="mt-2 rounded-lg bg-white p-2 italic text-ink">
							Note: {selectedOrder.customerDetails.notes}
						</p>
					{/if}

					{#if !selectedOrder.customerId}
						<div class="mt-3 border-t border-border pt-3">
							<p class="font-semibold text-burgundy">Guest Order — Link to Account</p>
							<div class="mt-1.5 flex gap-2">
								<input
									type="email"
									bind:value={linkEmailInput}
									placeholder="Customer registered email"
									class="flex-1 rounded-lg border border-border bg-white px-2.5 py-1 text-xs"
								/>
								<button
									type="button"
									disabled={busy || !linkEmailInput.trim()}
									onclick={linkGuestOrder}
									class="inline-flex items-center gap-1 rounded-lg bg-burgundy px-3 py-1 text-xs font-semibold text-offwhite"
								>
									<Link2 class="h-3 w-3" />
									Link
								</button>
							</div>
						</div>
					{/if}
				</div>

				<div class="rounded-2xl bg-offwhite p-4">
					<p class="font-semibold uppercase text-burgundy">Items & Breakdown</p>
					<ul class="mt-2 space-y-1.5">
						{#each selectedOrder.items as item}
							<li class="flex justify-between">
								<span>{item.quantity} × {item.name} ({item.weight})</span>
								<span class="font-semibold">{formatINR(item.lineTotal)}</span>
							</li>
						{/each}
					</ul>
					<dl class="mt-3 space-y-1 border-t border-border pt-2 text-muted">
						<div class="flex justify-between">
							<dt>Subtotal</dt>
							<dd>{formatINR(selectedOrder.subtotal)}</dd>
						</div>
						{#if selectedOrder.discount > 0}
							<div class="flex justify-between text-emerald-800">
								<dt>Discount ({selectedOrder.couponCode || 'Admin'})</dt>
								<dd>-{formatINR(selectedOrder.discount)}</dd>
							</div>
						{/if}
						<div class="flex justify-between">
							<dt>Delivery</dt>
							<dd>{formatINR(selectedOrder.shippingCharge)}</dd>
						</div>
						<div class="flex justify-between pt-1 text-sm font-bold text-burgundy">
							<dt>Final Total</dt>
							<dd>{formatINR(selectedOrder.total)}</dd>
						</div>
					</dl>
				</div>
			</div>

			{#if selectedOrder.statusHistory && selectedOrder.statusHistory.length > 0}
				<div class="mt-4 rounded-2xl border border-border bg-offwhite/60 p-4">
					<p class="text-xs font-semibold uppercase text-muted">Audit Timeline</p>
					<ul class="mt-2 space-y-1.5 text-xs">
						{#each selectedOrder.statusHistory as entry}
							<li class="flex flex-wrap items-center justify-between gap-2">
								<span>
									<strong class="text-burgundy">{entry.status}</strong> — {entry.note || 'Updated'}
									{entry.updatedBy ? ` (${entry.updatedBy})` : ''}
								</span>
								<span class="text-[11px] text-muted">{formatDate(entry.updatedAt)}</span>
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			<div class="print:hidden mt-5 space-y-4 border-t border-border pt-5">
				<div class="grid gap-4 sm:grid-cols-3">
					<div>
						<label for="o-status" class="block text-xs font-semibold uppercase text-muted">
							Order Status
						</label>
						<select
							id="o-status"
							bind:value={newStatus}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						>
							{#each orderStatuses as st}
								<option value={st}>{st}</option>
							{/each}
						</select>
					</div>
					<div>
						<label for="p-status" class="block text-xs font-semibold uppercase text-muted">
							Payment Status
						</label>
						<select
							id="p-status"
							bind:value={newPaymentStatus}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						>
							{#each paymentStatuses as pst}
								<option value={pst}>{pst}</option>
							{/each}
						</select>
					</div>
					<div>
						<label for="p-method" class="block text-xs font-semibold uppercase text-muted">
							Payment Method
						</label>
						<select
							id="p-method"
							bind:value={newPaymentMethod}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						>
							<option value="RAZORPAY">RAZORPAY</option>
							<option value="WHATSAPP">WHATSAPP</option>
							<option value="UPI">UPI</option>
							<option value="CASH">CASH</option>
							<option value="BANK_TRANSFER">BANK_TRANSFER</option>
							<option value="OTHER">OTHER</option>
						</select>
					</div>
				</div>

				<div class="grid gap-4 sm:grid-cols-3">
					<div>
						<label for="e-disc" class="block text-xs font-semibold uppercase text-muted">
							Discount (₹)
						</label>
						<input
							id="e-disc"
							type="number"
							min="0"
							bind:value={editDiscount}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					<div>
						<label for="e-ship" class="block text-xs font-semibold uppercase text-muted">
							Delivery (₹)
						</label>
						<input
							id="e-ship"
							type="number"
							min="0"
							bind:value={editShipping}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					{#if newPaymentStatus === 'PARTIALLY_PAID'}
						<div>
							<label for="e-paid" class="block text-xs font-semibold uppercase text-muted">
								Amount Paid (₹)
							</label>
							<input
								id="e-paid"
								type="number"
								min="0"
								bind:value={editAmountPaid}
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
					{/if}
				</div>

				<div class="grid gap-4 sm:grid-cols-2">
					<div>
						<label for="o-note" class="block text-xs font-semibold uppercase text-muted">
							Audit / WhatsApp Note
						</label>
						<input
							id="o-note"
							type="text"
							bind:value={statusNote}
							placeholder="Reason for edit or delivery note"
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					{#if selectedOrder.paymentStatus === 'PAID'}
						<div>
							<label for="r-amt" class="block text-xs font-semibold uppercase text-muted">
								Refund Amount (₹, max {selectedOrder.total})
							</label>
							<input
								id="r-amt"
								type="number"
								min="1"
								max={selectedOrder.total}
								bind:value={refundAmountInput}
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
					{/if}
				</div>

				<div class="flex flex-wrap items-center justify-between gap-3 pt-2">
					<div class="flex flex-wrap items-center gap-2">
						{#if selectedOrder.paymentStatus === 'PAID'}
							<button
								type="button"
								disabled={busy}
								onclick={issueRefund}
								class="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
							>
								<RotateCcw class="h-3.5 w-3.5" />
								Issue Refund
							</button>
						{/if}
						<a
							href={getCustomerWhatsAppInvoiceUrl(selectedOrder, newStatus)}
							target="_blank"
							rel="noopener noreferrer"
							class="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
						>
							<MessageCircle class="h-3.5 w-3.5" />
							Send Invoice via WhatsApp
						</a>
						<button
							type="button"
							disabled={busy}
							onclick={() => openDeleteModal(selectedOrder!)}
							class="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
						>
							<Trash2 class="h-3.5 w-3.5" />
							Delete Order
						</button>
					</div>

					<div class="flex gap-2">
						<button
							type="button"
							onclick={() => (selectedOrder = null)}
							class="rounded-full border border-border px-5 py-2 text-xs font-semibold"
						>
							Close
						</button>
						<button
							type="button"
							disabled={busy}
							onclick={updateOrder}
							class="rounded-full bg-burgundy px-6 py-2 text-xs font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
						>
							{busy ? 'Saving...' : 'Save Changes'}
						</button>
					</div>
				</div>
			</div>
		</div>
	</div>
{/if}

{#if deleteTarget}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 backdrop-blur-xs">
		<div class="w-full max-w-md rounded-3xl border border-border bg-white p-6 shadow-2xl">
			<div class="flex items-start justify-between gap-3">
				<div class="flex items-center gap-3">
					<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
						<AlertTriangle class="h-5 w-5" />
					</div>
					<div>
						<h2 class="font-serif text-2xl font-bold text-ink">Delete Order</h2>
						<p class="font-mono text-xs font-semibold text-burgundy">{deleteTarget.orderId}</p>
					</div>
				</div>
				<button
					type="button"
					onclick={() => (deleteTarget = null)}
					class="rounded-full p-1 text-muted hover:bg-cream"
					aria-label="Close modal"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<div class="mt-4 space-y-3 text-xs leading-relaxed text-ink">
				<p>
					Permanently delete order <strong>{deleteTarget.orderId}</strong> for
					<strong>{deleteTarget.customerDetails.name}</strong> ({formatINR(deleteTarget.total)}) and
					its stored invoice record?
				</p>

				{#if !deleteTarget.stockRestored && deleteTarget.orderStatus !== 'CANCELLED' && deleteTarget.orderStatus !== 'REFUND'}
					<label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-cream/40 p-3">
						<input
							type="checkbox"
							bind:checked={restoreStockOnDelete}
							class="mt-0.5 accent-burgundy"
						/>
						<span>Restore ordered product quantities back to store stock before deleting.</span>
					</label>
				{/if}
			</div>

			<div class="mt-6 flex justify-end gap-3">
				<button
					type="button"
					disabled={deletingOrder}
					onclick={() => (deleteTarget = null)}
					class="rounded-full border border-border px-4 py-2 text-xs font-semibold text-ink hover:bg-cream"
				>
					Cancel
				</button>
				<button
					type="button"
					disabled={deletingOrder}
					onclick={confirmDeleteOrder}
					class="inline-flex items-center gap-1.5 rounded-full bg-rose-700 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
				>
					<Trash2 class="h-3.5 w-3.5" />
					{deletingOrder ? 'Deleting...' : 'Delete Order'}
				</button>
			</div>
		</div>
	</div>
{/if}
