<script lang="ts">
	import { Download } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { formatINR } from '#lib/utils/format';

	let { data }: PageProps = $props();
	let rangeDays = $state<14 | 30>(14);

	let visibleDays = $derived(
		rangeDays === 14 ? data.dailySales30.slice(-14) : data.dailySales30
	);
	let maxDaily = $derived(Math.max(1, ...visibleDays.map((d) => d.revenue)));
	let maxFlavour = $derived(
		Math.max(1, ...data.flavourBreakdown.map((f) => f.revenue))
	);

	function downloadRevenueCsv() {
		const rows = [
			'Date,PaidOrders,VerifiedRevenueINR',
			...visibleDays.map((d) => `${d.date},${d.count},${d.revenue}`)
		];
		const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `luckies-revenue-${rangeDays}d.csv`;
		a.click();
		URL.revokeObjectURL(url);
	}
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<div>
		<h1 class="font-serif text-3xl font-bold text-ink">Sales & Revenue Analytics</h1>
		<p class="text-sm text-muted">
			Verified revenue reports, flavour performance, payment channel split, and daily/monthly trends.
		</p>
	</div>
	<button
		type="button"
		onclick={downloadRevenueCsv}
		class="inline-flex items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-cream"
	>
		<Download class="h-3.5 w-3.5" />
		Export {rangeDays}d Revenue CSV
	</button>
</div>

<div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<p class="text-xs font-semibold uppercase text-muted">Verified Paid Revenue</p>
		<p class="mt-2 font-serif text-3xl font-bold text-burgundy">
			{formatINR(data.totals.paidRevenue)}
		</p>
		<p class="mt-1 text-xs text-muted">{data.totals.paidOrderCount} paid orders</p>
	</div>
	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<p class="text-xs font-semibold uppercase text-muted">Razorpay vs WhatsApp Paid</p>
		<p class="mt-2 font-serif text-2xl font-bold text-ink">
			{formatINR(data.totals.razorpayPaidRevenue)}
		</p>
		<p class="mt-1 text-xs text-muted">
			WhatsApp Paid: {formatINR(data.totals.whatsappPaidRevenue)}
		</p>
	</div>
	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<p class="text-xs font-semibold uppercase text-muted">Pending WhatsApp Value</p>
		<p class="mt-2 font-serif text-3xl font-bold text-amber-800">
			{formatINR(data.totals.pendingWhatsApp)}
		</p>
		<p class="mt-1 text-xs text-muted">Awaiting confirmation/payment</p>
	</div>
	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<p class="text-xs font-semibold uppercase text-muted">Refunded Total</p>
		<p class="mt-2 font-serif text-3xl font-bold text-stone-700">
			{formatINR(data.totals.refundedTotal)}
		</p>
	</div>
</div>

<!-- Daily Sales Chart -->
<div class="mt-6 rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="font-serif text-2xl font-bold text-ink">Daily Verified Revenue</h2>
		<div class="inline-flex rounded-full border border-border bg-offwhite p-1 text-xs font-semibold">
			<button
				type="button"
				onclick={() => (rangeDays = 14)}
				class="rounded-full px-3 py-1 {rangeDays === 14 ? 'bg-burgundy text-offwhite' : 'text-muted'}"
			>
				14 Days
			</button>
			<button
				type="button"
				onclick={() => (rangeDays = 30)}
				class="rounded-full px-3 py-1 {rangeDays === 30 ? 'bg-burgundy text-offwhite' : 'text-muted'}"
			>
				30 Days
			</button>
		</div>
	</div>

	<div class="mt-6 flex items-end gap-1.5 overflow-x-auto pb-2">
		{#each visibleDays as day}
			{@const heightPct = Math.max(4, Math.round((day.revenue / maxDaily) * 100))}
			<div class="flex min-w-6 flex-1 flex-col items-center gap-1.5">
				<div class="flex h-36 w-full items-end justify-center rounded-lg bg-cream/40 p-1">
					<div
						title="{day.date}: {formatINR(day.revenue)} ({day.count} paid orders)"
						class="w-full rounded-md bg-burgundy transition-all"
						style="height: {heightPct}%;"
					></div>
				</div>
				<span class="text-[9px] text-muted">{day.date.slice(5)}</span>
			</div>
		{/each}
	</div>
</div>

<div class="mt-6 grid gap-6 lg:grid-cols-3">
	<!-- Flavour Breakdown -->
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
		<h2 class="font-serif text-2xl font-bold text-ink">Sales by Flavour</h2>
		{#if data.flavourBreakdown.length === 0}
			<p class="mt-4 text-sm text-muted">Populates once orders are paid.</p>
		{:else}
			<div class="mt-4 space-y-3 text-xs">
				{#each data.flavourBreakdown as flav}
					{@const pct = Math.max(5, Math.round((flav.revenue / maxFlavour) * 100))}
					<div>
						<div class="flex justify-between font-semibold">
							<span class="text-ink">{flav.flavour} ({flav.units} units)</span>
							<span class="text-burgundy">{formatINR(flav.revenue)}</span>
						</div>
						<div class="mt-1 h-2 w-full overflow-hidden rounded-full bg-cream">
							<div class="h-full rounded-full bg-burgundy" style="width: {pct}%;"></div>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Monthly Sales -->
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
		<h2 class="font-serif text-2xl font-bold text-ink">Monthly Revenue Report</h2>
		{#if data.monthlySales.length === 0}
			<p class="mt-4 text-sm text-muted">No verified paid sales yet.</p>
		{:else}
			<ul class="mt-4 divide-y divide-border text-sm">
				{#each data.monthlySales as m}
					<li class="flex justify-between py-2.5">
						<span class="font-medium text-ink">{m.month} ({m.count} orders)</span>
						<span class="font-bold text-burgundy">{formatINR(m.revenue)}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<!-- Popular Products -->
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
		<h2 class="font-serif text-2xl font-bold text-ink">Top Selling Packs</h2>
		{#if data.popularProducts.length === 0}
			<p class="mt-4 text-sm text-muted">Populates once orders are paid.</p>
		{:else}
			<ul class="mt-4 divide-y divide-border text-sm">
				{#each data.popularProducts as prod}
					<li class="flex justify-between py-2.5">
						<div>
							<p class="font-semibold text-ink">{prod.name}</p>
							<p class="text-xs text-muted">{prod.weight} · {prod.units} units sold</p>
						</div>
						<span class="font-bold text-burgundy">{formatINR(prod.revenue)}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>
