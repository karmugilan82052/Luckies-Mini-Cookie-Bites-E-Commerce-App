<script lang="ts">
	import { page } from '$app/state';
	import { CheckCircle2, Clock, FileText, MessageCircle, PackageCheck, Printer, Truck } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import {
		formatDate,
		formatINR,
		getOrderStatusBadgeClass,
		getPaymentStatusBadgeClass
	} from '#lib/utils/format';

	let { data }: PageProps = $props();

	const steps = ['NEW', 'CONFIRMED', 'PREPARING', 'DISPATCHED', 'DELIVERED'] as const;
	let currentStepIndex = $derived(
		steps.indexOf(data.order.orderStatus as (typeof steps)[number])
	);

	let whatsappConfirmLink = $derived.by(() => {
		const msg = `Hi ${BRAND.name}, following up on my order ${data.order.orderId} (Total: ${formatINR(data.order.total)}).`;
		return `${BRAND.whatsappUrl}?text=${encodeURIComponent(msg)}`;
	});

	let invoiceDownloadHref = $derived.by(() => {
		const tok = page.url.searchParams.get('token');
		return `/api/invoices/${data.order.orderId}${tok ? `?token=${encodeURIComponent(tok)}&download=1` : '?download=1'}`;
	});
</script>

<svelte:head>
	<title>Order {data.order.orderId} | {BRAND.name}</title>
</svelte:head>

<section class="mx-auto max-w-4xl px-4 py-12 sm:px-6">
	<div class="rounded-3xl border border-border bg-white p-6 shadow-(--shadow-card) sm:p-8">
		<div class="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
			<div>
				<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">
					Order Reference
				</p>
				<h1 class="mt-1 font-serif text-3xl font-bold text-ink">{data.order.orderId}</h1>
				<p class="mt-1 text-xs text-muted">Placed on {formatDate(data.order.createdAt)}</p>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<span
					class="rounded-full border px-3 py-1 text-xs font-semibold {getOrderStatusBadgeClass(data.order.orderStatus)}"
				>
					Status: {data.order.orderStatus}
				</span>
				<span
					class="rounded-full border px-3 py-1 text-xs font-semibold {getPaymentStatusBadgeClass(data.order.paymentStatus)}"
				>
					{data.order.paymentMethod} · {data.order.paymentStatus}
				</span>
				<a
					href={invoiceDownloadHref}
					class="print:hidden inline-flex items-center gap-1.5 rounded-full bg-cream px-3 py-1 text-xs font-semibold text-burgundy hover:bg-gold/30"
				>
					<FileText class="h-3.5 w-3.5" />
					PDF Invoice
				</a>
				<button
					type="button"
					onclick={() => window.print()}
					class="print:hidden inline-flex items-center gap-1.5 rounded-full border border-border bg-offwhite px-3 py-1 text-xs font-semibold text-ink hover:bg-cream"
				>
					<Printer class="h-3.5 w-3.5" />
					Print Receipt
				</button>
			</div>
		</div>

		<!-- Lifecycle Tracker -->
		{#if data.order.orderStatus !== 'CANCELLED' && data.order.orderStatus !== 'REFUND'}
			<div class="mt-8">
				<h2 class="text-xs font-semibold tracking-wider uppercase text-muted">Order Progress</h2>
				<div class="mt-4 grid grid-cols-5 gap-2">
					{#each steps as step, idx}
						{@const reached = currentStepIndex >= idx}
						<div class="flex flex-col items-center text-center">
							<div
								class="flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold {reached
									? 'border-burgundy bg-burgundy text-offwhite'
									: 'border-border bg-offwhite text-muted'}"
							>
								{#if idx === 0}
									<Clock class="h-4 w-4" />
								{:else if idx === 1}
									<CheckCircle2 class="h-4 w-4" />
								{:else if idx === 2}
									<PackageCheck class="h-4 w-4" />
								{:else if idx === 3}
									<Truck class="h-4 w-4" />
								{:else}
									<CheckCircle2 class="h-4 w-4" />
								{/if}
							</div>
							<span class="mt-2 text-[10px] font-semibold tracking-wide {reached ? 'text-burgundy' : 'text-muted'}">
								{step}
							</span>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		{#if data.order.paymentMethod === 'WHATSAPP' && data.order.orderStatus === 'NEW'}
			<div class="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold/40 bg-cream/60 p-4">
				<div class="text-xs leading-relaxed text-ink">
					<strong class="text-burgundy">Awaiting WhatsApp Confirmation:</strong> Your order is saved.
					Send your order message on WhatsApp so we can confirm and process it.
				</div>
				<a
					href={whatsappConfirmLink}
					target="_blank"
					rel="noopener noreferrer"
					class="inline-flex items-center gap-1.5 rounded-full bg-burgundy px-4 py-2 text-xs font-semibold text-offwhite"
				>
					<MessageCircle class="h-3.5 w-3.5" />
					Open WhatsApp
				</a>
			</div>
		{/if}

		<!-- Items & Delivery -->
		<div class="mt-8 grid gap-8 border-t border-border pt-6 md:grid-cols-2">
			<div>
				<h2 class="font-serif text-xl font-bold text-ink">Ordered Items</h2>
				<ul class="mt-3 divide-y divide-border text-sm">
					{#each data.order.items as item}
						<li class="flex justify-between py-2.5">
							<span>
								{item.quantity} × {item.name} <span class="text-xs text-muted">({item.weight})</span>
							</span>
							<span class="font-semibold">{formatINR(item.lineTotal)}</span>
						</li>
					{/each}
				</ul>

				<dl class="mt-4 space-y-1.5 border-t border-border pt-3 text-sm">
					<div class="flex justify-between text-muted">
						<dt>Subtotal</dt>
						<dd>{formatINR(data.order.subtotal)}</dd>
					</div>
					{#if data.order.discount > 0}
						<div class="flex justify-between text-emerald-800">
							<dt>Discount ({data.order.couponCode})</dt>
							<dd>-{formatINR(data.order.discount)}</dd>
						</div>
					{/if}
					<div class="flex justify-between text-muted">
						<dt>Delivery</dt>
						<dd>{formatINR(data.order.shippingCharge)}</dd>
					</div>
					<div class="flex justify-between pt-1 text-base font-bold text-burgundy">
						<dt>Total</dt>
						<dd>{formatINR(data.order.total)}</dd>
					</div>
				</dl>
			</div>

			<div>
				<h2 class="font-serif text-xl font-bold text-ink">
					{data.order.customerDetails.deliveryType === 'PICKUP' ? 'Pickup Details' : 'Delivery Details'}
				</h2>
				<div class="mt-3 space-y-1 text-sm text-muted">
					<p class="font-semibold text-ink">{data.order.customerDetails.name}</p>
					<p>{data.order.customerDetails.phone}</p>
					<p>{data.order.customerDetails.email}</p>
					{#if data.order.customerDetails.deliveryType === 'PICKUP'}
						<p class="pt-1 font-medium text-burgundy">Store Pickup</p>
					{:else}
						<p class="pt-1">
							{data.order.customerDetails.address}, {data.order.customerDetails.city},
							{data.order.customerDetails.state} - {data.order.customerDetails.pincode}
						</p>
					{/if}
					{#if data.order.customerDetails.notes}
						<p class="pt-2 text-xs italic">Note: {data.order.customerDetails.notes}</p>
					{/if}
				</div>
			</div>
		</div>
	</div>
</section>

