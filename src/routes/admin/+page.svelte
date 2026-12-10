<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import {
		AlertTriangle,
		ArrowRight,
		CheckCircle2,
		Clock,
		Cookie,
		Database,
		IndianRupee,
		Plus,
		ShoppingBag,
		TrendingUp
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { toast } from '#lib/stores/toast.svelte';
	import {
		formatDate,
		formatINR,
		getOrderStatusBadgeClass,
		getPaymentStatusBadgeClass
	} from '#lib/utils/format';
	import type { Product } from '#lib/types';

	let { data }: PageProps = $props();
	let seeding = $state(false);
	let restockingId = $state<string | null>(null);

	let maxTrend = $derived(Math.max(1, ...data.last7Days.map((d) => d.revenue)));

	async function seedCatalogue() {
		seeding = true;
		try {
			const res = await fetch('/api/admin/seed', { method: 'POST' });
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Failed to seed catalogue');
			toast.success(`Seeded ${payload.inserted} initial products to Firestore.`);
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Seed failed');
		} finally {
			seeding = false;
		}
	}

	async function quickRestock(product: Product, addUnits = 10) {
		restockingId = product.id;
		try {
			const res = await fetch(`/api/admin/products/${product.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ stock: Number(product.stock) + addUnits })
			});
			if (!res.ok) throw new Error('Restock failed');
			toast.success(`Added +${addUnits} units to ${product.name} (${product.weight})`);
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Failed to restock');
		} finally {
			restockingId = null;
		}
	}
</script>

<!-- Top Action Banner -->
{#if data.needsSeed}
	<div class="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold/50 bg-cream p-5">
		<div>
			<p class="font-serif text-xl font-bold text-burgundy">Initial Catalogue Not Yet Seeded</p>
			<p class="text-xs text-muted">
				Populate Firestore with your 5 core flavours × 4 pack sizes, dips, takeaway packs, and gift
				boxes in one click.
			</p>
		</div>
		<button
			type="button"
			disabled={seeding}
			onclick={seedCatalogue}
			class="inline-flex items-center gap-2 rounded-full bg-burgundy px-5 py-2.5 text-xs font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
		>
			<Database class="h-4 w-4" />
			{seeding ? 'Seeding...' : 'Initialize Catalogue in Firestore'}
		</button>
	</div>
{/if}

<!-- Executive KPI Row -->
<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<div class="flex items-center justify-between">
			<span class="text-xs font-semibold uppercase tracking-wider text-muted">Verified Revenue</span>
			<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-burgundy/10 text-burgundy">
				<IndianRupee class="h-4 w-4" />
			</div>
		</div>
		<p class="mt-3 font-serif text-3xl font-bold text-burgundy">
			{formatINR(data.stats.verifiedRevenue)}
		</p>
		<p class="mt-1 text-xs text-muted">
			Avg. Order Value: <strong class="text-ink">{formatINR(data.stats.averageOrderValue)}</strong>
		</p>
	</div>

	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<div class="flex items-center justify-between">
			<span class="text-xs font-semibold uppercase tracking-wider text-muted">Total Orders</span>
			<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-gold/20 text-gold-dark">
				<ShoppingBag class="h-4 w-4" />
			</div>
		</div>
		<p class="mt-3 font-serif text-3xl font-bold text-ink">{data.stats.totalOrders}</p>
		<p class="mt-1 text-xs text-muted">
			{data.stats.razorpayPaidCount} Razorpay Paid · {data.stats.whatsappCount} WhatsApp
		</p>
	</div>

	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<div class="flex items-center justify-between">
			<span class="text-xs font-semibold uppercase tracking-wider text-muted">Active Pipeline</span>
			<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
				<Clock class="h-4 w-4" />
			</div>
		</div>
		<p class="mt-3 font-serif text-3xl font-bold text-ink">{data.stats.pendingOrders}</p>
		<p class="mt-1 text-xs text-muted">
			{data.stats.completedOrders} Delivered · {data.pipeline.NEW} Awaiting Confirm
		</p>
	</div>

	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<div class="flex items-center justify-between">
			<span class="text-xs font-semibold uppercase tracking-wider text-muted">Catalogue Health</span>
			<div class="flex h-8 w-8 items-center justify-center rounded-lg {data.stats.lowStockCount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
				{#if data.stats.lowStockCount > 0}
					<AlertTriangle class="h-4 w-4" />
				{:else}
					<Cookie class="h-4 w-4" />
				{/if}
			</div>
		</div>
		<p class="mt-3 font-serif text-3xl font-bold text-ink">{data.stats.totalProducts}</p>
		<p class="mt-1 text-xs {data.stats.lowStockCount > 0 ? 'font-semibold text-rose-700' : 'text-muted'}">
			{data.stats.lowStockCount} low-stock SKU{data.stats.lowStockCount === 1 ? '' : 's'} (≤5 units)
		</p>
	</div>
</div>

<!-- Order Pipeline Bar & 7-Day Revenue Chart -->
<div class="mt-6 grid gap-6 lg:grid-cols-12">
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card) lg:col-span-7">
		<div class="flex items-center justify-between">
			<div class="flex items-center gap-2">
				<TrendingUp class="h-4 w-4 text-burgundy" />
				<h2 class="font-serif text-xl font-bold text-ink">7-Day Paid Revenue</h2>
			</div>
			<a href="/admin/analytics" class="text-xs font-semibold text-burgundy hover:underline">
				Full Analytics →
			</a>
		</div>

		<div class="mt-6 grid grid-cols-7 gap-3">
			{#each data.last7Days as day}
				{@const heightPct = Math.max(6, Math.round((day.revenue / maxTrend) * 100))}
				<div class="flex flex-col items-center gap-2">
					<span class="text-xs font-semibold text-muted">
						{day.revenue > 0 ? formatINR(day.revenue) : '—'}
					</span>
					<div class="flex h-32 w-full items-end rounded-xl bg-cream/45 p-1">
						<div
							title="{day.date}: {formatINR(day.revenue)} ({day.count} paid)"
							class="w-full rounded-lg bg-burgundy transition-all"
							style="height: {heightPct}%;"
						></div>
					</div>
					<span class="text-xs font-semibold text-ink">{day.label}</span>
				</div>
			{/each}
		</div>
	</div>

	<!-- Order Pipeline Funnel -->
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card) lg:col-span-5">
		<div class="flex items-center justify-between">
			<h2 class="font-serif text-xl font-bold text-ink">Order Lifecycle Pipeline</h2>
			<a href="/admin/orders" class="text-xs font-semibold text-burgundy hover:underline">
				Open Queue →
			</a>
		</div>

		<div class="mt-4 space-y-2.5 text-xs">
			{#each [
				['NEW', 'New / Unconfirmed', data.pipeline.NEW],
				['CONFIRMED', 'Confirmed', data.pipeline.CONFIRMED],
				['PREPARING', 'Preparing Batch', data.pipeline.PREPARING],
				['DISPATCHED', 'Dispatched', data.pipeline.DISPATCHED],
				['DELIVERED', 'Delivered', data.pipeline.DELIVERED],
				['CANCELLED', 'Cancelled', data.pipeline.CANCELLED],
				['REFUND', 'Refunded', data.pipeline.REFUND]
			] as [code, label, count]}
				<div class="flex items-center justify-between rounded-xl border border-border/70 bg-offwhite px-3.5 py-2">
					<div class="flex items-center gap-2.5">
						<span class="rounded-full border px-2 py-0.5 text-xs font-bold {getOrderStatusBadgeClass(code as any)}">
							{code}
						</span>
						<span class="font-medium text-ink">{label}</span>
					</div>
					<span class="font-bold text-burgundy">{count}</span>
				</div>
			{/each}
		</div>
	</div>
</div>

<!-- Needs Attention + Low Stock Restock + Recent Orders -->
<div class="mt-6 grid gap-6 lg:grid-cols-12">
	<!-- Recent Orders -->
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card) lg:col-span-8">
		<div class="flex items-center justify-between">
			<h2 class="font-serif text-2xl font-bold text-ink">Recent Orders</h2>
			<a href="/admin/orders" class="inline-flex items-center gap-1 text-xs font-semibold text-burgundy hover:underline">
				Manage All
				<ArrowRight class="h-3.5 w-3.5" />
			</a>
		</div>

		{#if data.recentOrders.length === 0}
			<div class="mt-6 rounded-2xl bg-cream/40 p-8 text-center text-sm text-muted">
				No orders recorded yet. Orders from Razorpay and WhatsApp checkout will appear here live.
			</div>
		{:else}
			<div class="mt-4 overflow-x-auto">
				<table class="w-full text-left text-xs">
					<thead class="border-b border-border text-muted uppercase">
						<tr>
							<th class="py-2.5 pr-3">Order ID</th>
							<th class="py-2.5 pr-3">Customer</th>
							<th class="py-2.5 pr-3">Total</th>
							<th class="py-2.5 pr-3">Payment</th>
							<th class="py-2.5">Status</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-border/70">
						{#each data.recentOrders as order}
							<tr class="hover:bg-offwhite/60">
								<td class="py-3 pr-3 font-mono font-bold text-burgundy">{order.orderId}</td>
								<td class="py-3 pr-3">
									<p class="font-semibold text-ink">{order.customerDetails.name}</p>
									<p class="text-xs text-muted">{formatDate(order.createdAt)}</p>
								</td>
								<td class="py-3 pr-3 font-bold text-ink">{formatINR(order.total)}</td>
								<td class="py-3 pr-3">
									<span
										class="rounded-full border px-2 py-0.5 text-xs font-semibold {getPaymentStatusBadgeClass(order.paymentStatus)}"
									>
										{order.paymentMethod}: {order.paymentStatus}
									</span>
								</td>
								<td class="py-3">
									<span
										class="rounded-full border px-2 py-0.5 text-xs font-semibold {getOrderStatusBadgeClass(order.orderStatus)}"
									>
										{order.orderStatus}
									</span>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>

	<!-- Actionable Low Stock Widget -->
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card) lg:col-span-4">
		<div class="flex items-center justify-between">
			<h2 class="font-serif text-2xl font-bold text-ink">Restock Alerts</h2>
			<a href="/admin/products" class="text-xs font-semibold text-burgundy hover:underline">
				Catalogue →
			</a>
		</div>

		{#if data.lowStockProducts.length === 0}
			<div class="mt-6 flex flex-col items-center rounded-2xl bg-emerald-50/70 p-6 text-center text-xs text-emerald-900">
				<CheckCircle2 class="h-6 w-6 text-emerald-700" />
				<p class="mt-2 font-semibold">All products have healthy stock levels.</p>
			</div>
		{:else}
			<ul class="mt-4 divide-y divide-border text-xs">
				{#each data.lowStockProducts as prod (prod.id)}
					<li class="flex items-center justify-between gap-2 py-3">
						<div class="min-w-0">
							<p class="truncate font-semibold text-ink">{prod.name}</p>
							<p class="text-muted">
								{prod.flavour} · {prod.weight} ·
								<span class="font-bold text-rose-700">{prod.stock} left</span>
							</p>
						</div>
						<button
							type="button"
							disabled={restockingId === prod.id}
							onclick={() => quickRestock(prod, 10)}
							class="inline-flex shrink-0 items-center gap-1 rounded-full bg-cream px-2.5 py-1 text-xs font-semibold text-burgundy hover:bg-gold/30 disabled:opacity-50"
						>
							<Plus class="h-3 w-3" />
							10
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>
