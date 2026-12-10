<script lang="ts">
	import { X, Plus, Minus, Trash2, ShoppingBag, ArrowRight, Sparkles } from '@lucide/svelte';
	import { cart } from '#lib/stores/cart.svelte';
	import { authStore } from '#lib/stores/auth.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatINR } from '#lib/utils/format';
	import type { Product, StoreSettings } from '#lib/types';
	import ProductVisual from '#lib/components/ui/ProductVisual.svelte';

	interface Props {
		settings: StoreSettings;
		dipUpsells?: Product[];
	}

	let { settings, dipUpsells = [] }: Props = $props();

	let threshold = $derived(settings.freeShippingThreshold ?? 0);
	let remainingForFree = $derived(threshold > 0 ? Math.max(0, threshold - cart.subtotal) : 0);
	let progressPct = $derived(
		threshold > 0 ? Math.min(100, Math.round((cart.subtotal / threshold) * 100)) : 0
	);

	let availableUpsells = $derived(
		dipUpsells.filter((d) => !cart.items.some((i) => i.productId === d.id))
	);

	function quickAddDip(dip: Product) {
		if (cart.addItem(dip, 1)) {
			toast.success(`Added ${dip.name}`);
		}
	}
</script>

{#if cart.isOpen}
	<div class="fixed inset-0 z-50 flex justify-end">
		<!-- Backdrop -->
		<button
			type="button"
			class="fixed inset-0 bg-ink/50 backdrop-blur-[2px]"
			onclick={() => cart.close()}
			aria-label="Close cart drawer"
		></button>

		<!-- Drawer Panel -->
		<aside
			aria-label="Shopping Cart"
			class="relative z-10 flex h-full w-full max-w-md flex-col bg-offwhite shadow-2xl"
		>
			<div class="flex items-center justify-between border-b border-border px-6 py-4">
				<div class="flex items-center gap-2.5">
					<ShoppingBag class="h-5 w-5 text-burgundy" />
					<h2 class="font-serif text-2xl font-semibold text-ink">
						Your Cart ({cart.count})
					</h2>
				</div>
				<button
					type="button"
					onclick={() => cart.close()}
					class="rounded-full p-1.5 text-muted hover:bg-cream hover:text-ink"
					aria-label="Close cart"
				>
					<X class="h-5 w-5" />
				</button>
			</div>

			{#if threshold > 0 && cart.items.length > 0}
				<div class="border-b border-border bg-cream/65 px-6 py-3">
					<p class="text-xs font-medium text-ink">
						{#if remainingForFree === 0}
							<span class="font-semibold text-emerald-800">You unlocked Free Delivery!</span>
						{:else}
							Add <strong class="text-burgundy">{formatINR(remainingForFree)}</strong> more for
							free delivery
						{/if}
					</p>
					<div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
						<div
							class="h-full rounded-full bg-burgundy transition-all duration-300"
							style="width: {progressPct}%;"
						></div>
					</div>
				</div>
			{/if}

			<div class="flex-1 overflow-y-auto px-6 py-5">
				{#if cart.items.length === 0}
					<div class="flex h-full flex-col items-center justify-center text-center">
						<div class="flex h-16 w-16 items-center justify-center rounded-full bg-cream text-burgundy">
							<ShoppingBag class="h-7 w-7" />
						</div>
						<p class="mt-4 font-serif text-2xl font-semibold text-ink">Your cart is empty</p>
						<p class="mt-1.5 max-w-xs text-sm text-muted">
							Explore our mini cookie bites, dips, and curated gift hampers.
						</p>
						<a
							href="/shop"
							onclick={() => cart.close()}
							class="mt-6 inline-flex items-center gap-2 rounded-full bg-burgundy px-6 py-2.5 text-sm font-semibold text-offwhite hover:bg-burgundy-dark"
						>
							Browse Shop
							<ArrowRight class="h-4 w-4" />
						</a>
					</div>
				{:else}
					<ul class="divide-y divide-border">
						{#each cart.items as item (item.productId)}
							<li class="flex gap-4 py-4">
								<a
									href="/product/{item.slug}"
									onclick={() => cart.close()}
									class="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-border"
								>
									<ProductVisual
										images={item.image ? [item.image] : []}
										name={item.name}
										flavour={item.flavour}
										weight={item.weight}
										class="h-full w-full"
									/>
								</a>

								<div class="flex flex-1 flex-col">
									<div class="flex items-start justify-between gap-2">
										<div>
											<a
												href="/product/{item.slug}"
												onclick={() => cart.close()}
												class="font-serif text-base font-semibold text-ink hover:text-burgundy"
											>
												{item.name}
											</a>
											<p class="text-xs text-muted">{item.flavour} · {item.weight}</p>
										</div>
										<button
											type="button"
											onclick={() => cart.removeItem(item.productId)}
											class="rounded p-1 text-muted hover:bg-rose-50 hover:text-rose-700"
											aria-label="Remove {item.name}"
										>
											<Trash2 class="h-4 w-4" />
										</button>
									</div>

									<div class="mt-auto flex items-center justify-between pt-2">
										<div class="inline-flex items-center rounded-full border border-border bg-white">
											<button
												type="button"
												onclick={() => cart.updateQuantity(item.productId, item.quantity - 1)}
												class="p-1.5 text-ink hover:text-burgundy"
												aria-label="Decrease quantity"
											>
												<Minus class="h-3.5 w-3.5" />
											</button>
											<span class="min-w-7 text-center text-xs font-semibold">
												{item.quantity}
											</span>
											<button
												type="button"
												onclick={() => cart.updateQuantity(item.productId, item.quantity + 1)}
												class="p-1.5 text-ink hover:text-burgundy"
												aria-label="Increase quantity"
											>
												<Plus class="h-3.5 w-3.5" />
											</button>
										</div>

										<span class="text-sm font-bold text-burgundy">
											{formatINR(item.price * item.quantity)}
										</span>
									</div>
								</div>
							</li>
						{/each}
					</ul>

					{#if availableUpsells.length > 0}
						<div class="mt-5 rounded-2xl border border-border bg-cream/45 p-4">
							<p class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-burgundy">
								<Sparkles class="h-3.5 w-3.5 text-gold-dark" />
								Pair with a Dip
							</p>
							<div class="mt-2.5 space-y-2">
								{#each availableUpsells as dip (dip.id)}
									<div class="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-border">
										<div class="text-xs">
											<p class="font-semibold text-ink">{dip.name}</p>
											<p class="text-[11px] text-muted">{formatINR(dip.price)}</p>
										</div>
										<button
											type="button"
											onclick={() => quickAddDip(dip)}
											class="rounded-full bg-cream px-3 py-1 text-[11px] font-semibold text-burgundy hover:bg-gold/30"
										>
											+ Add
										</button>
									</div>
								{/each}
							</div>
						</div>
					{/if}
				{/if}
			</div>

			{#if cart.items.length > 0}
				<div class="border-t border-border bg-cream/60 px-6 py-5">
					<div class="flex items-center justify-between text-sm">
						<span class="text-muted">Subtotal</span>
						<span class="text-lg font-bold text-burgundy">{formatINR(cart.subtotal)}</span>
					</div>
					<p class="mt-1 text-xs text-muted">
						Coupons & delivery charges calculated at checkout.
					</p>

					<div class="mt-4 grid grid-cols-2 gap-3">
						<a
							href="/cart"
							onclick={() => cart.close()}
							class="inline-flex items-center justify-center rounded-full border border-burgundy/30 bg-white px-4 py-2.5 text-sm font-semibold text-burgundy hover:bg-cream"
						>
							View Cart
						</a>
						<a
							href={authStore.user ? '/checkout' : '/account?next=%2Fcheckout'}
							onclick={() => cart.close()}
							class="inline-flex items-center justify-center gap-1.5 rounded-full bg-burgundy px-4 py-2.5 text-sm font-semibold text-offwhite hover:bg-burgundy-dark"
						>
							{authStore.user ? 'Checkout' : 'Login to Buy'}
							<ArrowRight class="h-4 w-4" />
						</a>
					</div>
				</div>
			{/if}
		</aside>
	</div>
{/if}
