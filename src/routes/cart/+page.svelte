<script lang="ts">
	import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2, X } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { cart } from '#lib/stores/cart.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatINR } from '#lib/utils/format';
	import ProductVisual from '#lib/components/ui/ProductVisual.svelte';

	let { data }: PageProps = $props();

	let couponInput = $state(cart.couponCode || '');
	let applyingCoupon = $state(false);
	let lastValidatedSubtotal = $state<number | null>(null);

	$effect(() => {
		const code = cart.couponCode;
		const sub = cart.subtotal;
		if (!code) {
			lastValidatedSubtotal = null;
			return;
		}
		if (lastValidatedSubtotal === null) {
			lastValidatedSubtotal = sub;
			return;
		}
		if (sub === lastValidatedSubtotal || sub <= 0) return;
		lastValidatedSubtotal = sub;

		fetch('/api/coupons/validate', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ code, subtotal: sub })
		})
			.then(async (res) => {
				const payload = await res.json().catch(() => ({}));
				if (!res.ok) {
					cart.clearCoupon();
					couponInput = '';
					toast.info(payload.error || `Coupon ${code} removed after cart update`);
					return;
				}
				cart.setCoupon(payload.code, payload.discount);
			})
			.catch(() => {});
	});

	let discountedSubtotal = $derived(Math.max(0, cart.subtotal - cart.discountAmount));
	let shippingCharge = $derived.by(() => {
		if (cart.items.length === 0) return 0;
		const threshold = data.settings.freeShippingThreshold;
		if (threshold !== null && threshold > 0 && discountedSubtotal >= threshold) return 0;
		return Math.max(0, data.settings.shippingCharge || 0);
	});
	let finalTotal = $derived(discountedSubtotal + shippingCharge);

	async function applyCoupon(e: SubmitEvent) {
		e.preventDefault();
		const code = couponInput.trim().toUpperCase();
		if (!code) return;
		applyingCoupon = true;
		try {
			const res = await fetch('/api/coupons/validate', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ code, subtotal: cart.subtotal })
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Invalid coupon code');
			cart.setCoupon(payload.code, payload.discount);
			couponInput = payload.code;
			toast.success(`Coupon ${payload.code} applied (-${formatINR(payload.discount)})`);
		} catch (err) {
			cart.clearCoupon();
			toast.error(err instanceof Error ? err.message : 'Unable to apply coupon');
		} finally {
			applyingCoupon = false;
		}
	}

	function removeCoupon() {
		cart.clearCoupon();
		couponInput = '';
		toast.info('Coupon removed');
	}
</script>

<svelte:head>
	<title>Shopping Cart | {BRAND.name}</title>
</svelte:head>

<section class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
	<h1 class="font-serif text-4xl font-bold text-ink">Your Cart</h1>

	{#if cart.items.length === 0}
		<div class="mt-10 flex flex-col items-center rounded-3xl border border-border bg-cream/40 px-6 py-16 text-center">
			<ShoppingBag class="h-12 w-12 text-burgundy/60" />
			<h2 class="mt-4 font-serif text-2xl font-bold text-ink">Your cart is currently empty</h2>
			<p class="mt-1.5 max-w-md text-sm text-muted">
				Browse our mini cookie bites, dips, takeaway packs, and custom gift hampers.
			</p>
			<a
				href="/shop"
				class="mt-6 inline-flex items-center gap-2 rounded-full bg-burgundy px-7 py-3 text-sm font-semibold text-offwhite hover:bg-burgundy-dark"
			>
				Explore Shop
				<ArrowRight class="h-4 w-4" />
			</a>
		</div>
	{:else}
		<div class="mt-8 grid gap-8 lg:grid-cols-12">
			<!-- Cart Line Items -->
			<div class="lg:col-span-8">
				<div class="divide-y divide-border rounded-2xl border border-border bg-white shadow-(--shadow-card)">
					{#each cart.items as item (item.productId)}
						<div class="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
							<a
								href="/product/{item.slug}"
								class="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-border"
							>
								<ProductVisual
									images={item.image ? [item.image] : []}
									name={item.name}
									flavour={item.flavour}
									weight={item.weight}
									class="h-full w-full"
								/>
							</a>

							<div class="flex-1">
								<a
									href="/product/{item.slug}"
									class="font-serif text-xl font-semibold text-ink hover:text-burgundy"
								>
									{item.name}
								</a>
								<p class="mt-0.5 text-xs text-muted">
									Flavour: {item.flavour} · Pack: {item.weight}
								</p>
								<p class="mt-1 text-sm font-semibold text-burgundy">
									{formatINR(item.price)} each
								</p>
							</div>

							<div class="flex items-center justify-between gap-4 sm:justify-end">
								<div class="inline-flex items-center rounded-full border border-border bg-offwhite">
									<button
										type="button"
										onclick={() => cart.updateQuantity(item.productId, item.quantity - 1)}
										class="p-2 text-ink hover:text-burgundy"
										aria-label="Decrease quantity"
									>
										<Minus class="h-3.5 w-3.5" />
									</button>
									<span class="min-w-8 text-center text-xs font-bold">{item.quantity}</span>
									<button
										type="button"
										onclick={() => cart.updateQuantity(item.productId, item.quantity + 1)}
										class="p-2 text-ink hover:text-burgundy"
										aria-label="Increase quantity"
									>
										<Plus class="h-3.5 w-3.5" />
									</button>
								</div>

								<span class="min-w-20 text-right text-base font-bold text-ink">
									{formatINR(item.price * item.quantity)}
								</span>

								<button
									type="button"
									onclick={() => cart.removeItem(item.productId)}
									class="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-700"
									aria-label="Remove item"
								>
									<Trash2 class="h-4 w-4" />
								</button>
							</div>
						</div>
					{/each}
				</div>
			</div>

			<!-- Summary & Coupon -->
			<div class="lg:col-span-4">
				<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
					<h2 class="font-serif text-2xl font-bold text-ink">Order Summary</h2>

					<form onsubmit={applyCoupon} class="mt-5">
						<label for="coupon-code" class="block text-xs font-semibold uppercase text-muted">
							Coupon Code
						</label>
						<div class="mt-1.5 flex gap-2">
							<div class="relative flex-1">
								<Tag class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
								<input
									id="coupon-code"
									type="text"
									bind:value={couponInput}
									placeholder="Enter code"
									class="w-full rounded-xl border border-border bg-offwhite py-2 pr-3 pl-9 text-sm uppercase"
								/>
							</div>
							<button
								type="submit"
								disabled={applyingCoupon}
								class="rounded-xl bg-cream px-4 py-2 text-xs font-semibold text-burgundy hover:bg-gold/25"
							>
								Apply
							</button>
						</div>
						{#if cart.couponCode}
							<div class="mt-2 flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900">
								<span>Applied: <strong>{cart.couponCode}</strong></span>
								<button type="button" onclick={removeCoupon} aria-label="Remove coupon">
									<X class="h-3.5 w-3.5" />
								</button>
							</div>
						{/if}
					</form>

					<dl class="mt-6 space-y-3 border-t border-border pt-4 text-sm">
						<div class="flex justify-between">
							<dt class="text-muted">Subtotal</dt>
							<dd class="font-semibold text-ink">{formatINR(cart.subtotal)}</dd>
						</div>
						{#if cart.discountAmount > 0}
							<div class="flex justify-between text-emerald-800">
								<dt>Coupon Discount</dt>
								<dd class="font-semibold">-{formatINR(cart.discountAmount)}</dd>
							</div>
						{/if}
						<div class="flex justify-between">
							<dt class="text-muted">Delivery Charge</dt>
							<dd class="font-semibold text-ink">
								{shippingCharge === 0 ? '₹0' : formatINR(shippingCharge)}
							</dd>
						</div>
						<div class="flex justify-between border-t border-border pt-3 text-base font-bold text-burgundy">
							<dt>Total</dt>
							<dd>{formatINR(finalTotal)}</dd>
						</div>
					</dl>

					<a
						href={data.user ? '/checkout' : '/account?next=%2Fcheckout'}
						class="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-burgundy py-3.5 text-sm font-semibold text-offwhite hover:bg-burgundy-dark"
					>
						{data.user ? 'Proceed to Checkout' : 'Sign In to Buy'}
						<ArrowRight class="h-4 w-4" />
					</a>
				</div>
			</div>
		</div>
	{/if}
</section>

