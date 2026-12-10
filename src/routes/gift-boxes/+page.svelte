<script lang="ts">
	import { goto } from '$app/navigation';
	import { Gift, MessageCircle, Minus, Plus, ShoppingBag, Sparkles } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { cart } from '#lib/stores/cart.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatINR } from '#lib/utils/format';
	import { groupProductsByFlavour } from '#lib/utils/catalogue';
	import ProductVisual from '#lib/components/ui/ProductVisual.svelte';

	let { data }: PageProps = $props();

	let selectedQuantities = $state<Record<string, number>>({});
	let selectedWeightByGroup = $state<Record<string, string>>({});
	let selectedBoxId = $state<string>('');
	let giftMessage = $state('');

	let cookieGroups = $derived(groupProductsByFlavour(data.cookiePacks));
	let allSelectable = $derived([...data.giftBoxes, ...data.cookiePacks, ...data.dips]);

	let selectedItems = $derived.by(() => {
		const list: Array<{ product: (typeof allSelectable)[number]; qty: number }> = [];
		if (selectedBoxId) {
			const box = data.giftBoxes.find((b) => b.id === selectedBoxId);
			if (box) list.push({ product: box, qty: 1 });
		}
		for (const [id, qty] of Object.entries(selectedQuantities)) {
			if (qty <= 0) continue;
			const prod = allSelectable.find((p) => p.id === id);
			if (prod) list.push({ product: prod, qty });
		}
		return list;
	});

	let totalItemsCount = $derived(selectedItems.reduce((s, x) => s + x.qty, 0));
	let totalAmount = $derived(
		selectedItems.reduce((s, x) => s + Number(x.product.price) * x.qty, 0)
	);

	function adjustQty(productId: string, delta: number, maxStock: number) {
		const curr = selectedQuantities[productId] ?? 0;
		const next = Math.max(0, Math.min(maxStock, curr + delta));
		selectedQuantities = { ...selectedQuantities, [productId]: next };
	}

	function addHamperToCart() {
		if (selectedItems.length === 0) {
			toast.error('Select at least one item or gift box to build your hamper.');
			return;
		}
		for (const entry of selectedItems) {
			cart.addItem(entry.product, entry.qty);
		}
		if (giftMessage.trim()) {
			cart.setGiftNote(`Gift Box Message: ${giftMessage.trim()}`);
		}
		toast.success('Your custom gift box selection has been added to cart!');
		cart.open();
	}

	async function proceedToCheckout() {
		if (selectedItems.length === 0) {
			toast.error('Select at least one item first.');
			return;
		}
		for (const entry of selectedItems) {
			cart.addItem(entry.product, entry.qty);
		}
		if (giftMessage.trim()) {
			cart.setGiftNote(`Gift Box Message: ${giftMessage.trim()}`);
		}
		if (!data.user) {
			toast.info('Please sign in or register to complete your purchase.');
			await goto('/account?next=%2Fcheckout');
			return;
		}
		await goto('/checkout');
	}

	let whatsappBuilderUrl = $derived.by(() => {
		const lines = [
			`Hello *${BRAND.name}*! I would like to customize a Gift Box / Hamper:`,
			...selectedItems.map(
				(x) => `• ${x.qty} × ${x.product.name} (${x.product.weight}) — ${formatINR(x.product.price * x.qty)}`
			),
			giftMessage.trim() ? `Gift Note: ${giftMessage.trim()}` : '',
			selectedItems.length > 0 ? `Estimated Total: ${formatINR(totalAmount)}` : ''
		].filter(Boolean);
		return `${BRAND.whatsappUrl}?text=${encodeURIComponent(lines.join('\n'))}`;
	});
</script>

<svelte:head>
	<title>Custom Gift Boxes & Hamper Builder | {BRAND.name}</title>
	<meta
		name="description"
		content="Build a custom Luckies Mini Cookie Bites gift box or celebration hamper with Pista, Badam, Chocolate, Red Velvet, Coffee, and dips."
	/>
</svelte:head>

<section class="border-b border-border bg-burgundy py-14 text-offwhite">
	<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
		<div class="inline-flex items-center gap-2 rounded-full border border-gold/40 px-3.5 py-1 text-xs font-semibold tracking-wider uppercase text-gold-light">
			<Sparkles class="h-3.5 w-3.5" />
			Interactive Hamper Builder
		</div>
		<h1 class="mt-3 font-serif text-4xl font-bold sm:text-5xl">
			Build Your Custom Gift Box
		</h1>
		<p class="mt-2 max-w-2xl text-sm text-cream/85">
			Pick your gift box style, mix and match your favourite mini cookie flavours and pack sizes,
			pair with Chocolate or Nutella dips, and include a personal gift message.
		</p>
	</div>
</section>

<section class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
	<div class="grid gap-10 lg:grid-cols-12">
		<!-- Builder Steps -->
		<div class="space-y-10 lg:col-span-8">
			<!-- Step 1: Gift Box Base -->
			<div>
				<h2 class="font-serif text-2xl font-bold text-ink">1. Choose a Gift Box / Hamper Base (Optional)</h2>
				<div class="mt-4 grid gap-4 sm:grid-cols-2">
					{#each data.giftBoxes as box (box.id)}
						{@const active = selectedBoxId === box.id}
						<button
							type="button"
							onclick={() => (selectedBoxId = active ? '' : box.id)}
							class="flex items-start gap-4 rounded-2xl border p-4 text-left transition-all {active
								? 'border-burgundy bg-cream/65 ring-1 ring-burgundy'
								: 'border-border bg-white hover:border-burgundy/40'}"
						>
							<div class="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-border">
								<ProductVisual
									images={box.images}
									name={box.name}
									flavour={box.flavour}
									weight={box.weight}
									category={box.category}
									class="h-full w-full"
								/>
							</div>
							<div class="flex-1">
								<p class="font-serif text-lg font-bold text-ink">{box.name}</p>
								<p class="mt-0.5 line-clamp-2 text-xs text-muted">{box.description}</p>
								<p class="mt-2 text-sm font-bold text-burgundy">{formatINR(box.price)}</p>
							</div>
						</button>
					{/each}
				</div>
			</div>

			<!-- Step 2: Cookie Flavours -->
			<div>
				<h2 class="font-serif text-2xl font-bold text-ink">2. Pick Mini Cookie Flavours & Pack Sizes</h2>
				<div class="mt-4 grid gap-4 sm:grid-cols-2">
					{#each cookieGroups as group (group.key)}
						{@const chosenVariant =
							group.variants.find((v) => v.id === selectedWeightByGroup[group.key]) ??
							group.defaultVariant}
						{@const qty = selectedQuantities[chosenVariant.id] ?? 0}
						<div class="rounded-2xl border border-border bg-white p-4 shadow-(--shadow-card)">
							<div class="flex items-start justify-between gap-2">
								<div>
									<h3 class="font-serif text-xl font-bold text-ink">{group.name}</h3>
									<p class="text-xs font-semibold text-burgundy">{formatINR(chosenVariant.price)}</p>
								</div>
								<span class="rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-semibold text-ink">
									{chosenVariant.weight}
								</span>
							</div>

							<div class="mt-3 flex flex-wrap gap-1.5">
								{#each group.variants as v (v.id)}
									<button
										type="button"
										onclick={() =>
											(selectedWeightByGroup = { ...selectedWeightByGroup, [group.key]: v.id })}
										class="rounded-lg border px-2.5 py-1 text-[11px] font-semibold {v.id ===
										chosenVariant.id
											? 'border-burgundy bg-burgundy text-offwhite'
											: 'border-border bg-offwhite text-ink'}"
									>
										{v.weight} ({formatINR(v.price)})
									</button>
								{/each}
							</div>

							<div class="mt-4 flex items-center justify-between border-t border-border/70 pt-3">
								<span class="text-xs text-muted">
									{chosenVariant.stock > 0 ? `${chosenVariant.stock} available` : 'Out of stock'}
								</span>
								<div class="inline-flex items-center rounded-full border border-border bg-offwhite">
									<button
										type="button"
										disabled={qty <= 0}
										onclick={() => adjustQty(chosenVariant.id, -1, chosenVariant.stock)}
										class="p-1.5 disabled:opacity-30"
										aria-label="Decrease {chosenVariant.name}"
									>
										<Minus class="h-3.5 w-3.5" />
									</button>
									<span class="min-w-7 text-center text-xs font-bold">{qty}</span>
									<button
										type="button"
										disabled={chosenVariant.stock <= 0 || qty >= chosenVariant.stock}
										onclick={() => adjustQty(chosenVariant.id, 1, chosenVariant.stock)}
										class="p-1.5 disabled:opacity-30"
										aria-label="Increase {chosenVariant.name}"
									>
										<Plus class="h-3.5 w-3.5" />
									</button>
								</div>
							</div>
						</div>
					{/each}
				</div>
			</div>

			<!-- Step 3: Dips & Spreads -->
			{#if data.dips.length > 0}
				<div>
					<h2 class="font-serif text-2xl font-bold text-ink">3. Add Chocolate & Nutella Dips</h2>
					<div class="mt-4 grid gap-4 sm:grid-cols-2">
						{#each data.dips as dip (dip.id)}
							{@const qty = selectedQuantities[dip.id] ?? 0}
							<div class="flex items-center justify-between gap-4 rounded-2xl border border-border bg-white p-4">
								<div>
									<h3 class="font-serif text-lg font-bold text-ink">{dip.name}</h3>
									<p class="text-xs text-muted">{dip.weight} · {formatINR(dip.price)}</p>
								</div>
								<div class="inline-flex items-center rounded-full border border-border bg-offwhite">
									<button
										type="button"
										disabled={qty <= 0}
										onclick={() => adjustQty(dip.id, -1, dip.stock)}
										class="p-1.5 disabled:opacity-30"
										aria-label="Decrease {dip.name}"
									>
										<Minus class="h-3.5 w-3.5" />
									</button>
									<span class="min-w-7 text-center text-xs font-bold">{qty}</span>
									<button
										type="button"
										disabled={dip.stock <= 0 || qty >= dip.stock}
										onclick={() => adjustQty(dip.id, 1, dip.stock)}
										class="p-1.5 disabled:opacity-30"
										aria-label="Increase {dip.name}"
									>
										<Plus class="h-3.5 w-3.5" />
									</button>
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}

			<!-- Step 4: Gift Note -->
			<div>
				<label for="gift-note" class="font-serif text-2xl font-bold text-ink">
					4. Gift Card Message (Optional)
				</label>
				<textarea
					id="gift-note"
					bind:value={giftMessage}
					rows="2"
					maxlength="240"
					placeholder="Write a birthday, festive, or thank-you message for the recipient..."
					class="mt-3 w-full rounded-2xl border border-border bg-white p-4 text-sm"
				></textarea>
			</div>
		</div>

		<!-- Live Hamper Summary -->
		<div class="lg:col-span-4">
			<div class="sticky top-24 rounded-3xl border border-border bg-white p-6 shadow-(--shadow-elevated)">
				<div class="flex items-center gap-2 border-b border-border pb-4">
					<Gift class="h-5 w-5 text-burgundy" />
					<h2 class="font-serif text-2xl font-bold text-ink">Your Box Summary</h2>
				</div>

				{#if selectedItems.length === 0}
					<p class="py-8 text-center text-sm text-muted">
						Select a gift box, mini cookie packs, or dips on the left to assemble your custom box.
					</p>
				{:else}
					<ul class="mt-4 divide-y divide-border text-xs">
						{#each selectedItems as entry (entry.product.id)}
							<li class="flex items-center justify-between gap-2 py-2.5">
								<span>
									<strong>{entry.qty}×</strong> {entry.product.name} ({entry.product.weight})
								</span>
								<span class="font-semibold text-burgundy">
									{formatINR(entry.product.price * entry.qty)}
								</span>
							</li>
						{/each}
					</ul>

					{#if giftMessage.trim()}
						<div class="mt-3 rounded-xl bg-cream/60 p-3 text-xs italic text-ink">
							“{giftMessage.trim()}”
						</div>
					{/if}

					<div class="mt-4 flex items-center justify-between border-t border-border pt-4">
						<span class="text-sm font-medium text-muted">{totalItemsCount} items</span>
						<span class="text-xl font-bold text-burgundy">{formatINR(totalAmount)}</span>
					</div>
				{/if}

				<div class="mt-5 space-y-2.5">
					<button
						type="button"
						disabled={selectedItems.length === 0}
						onclick={proceedToCheckout}
						class="flex w-full items-center justify-center gap-2 rounded-full bg-burgundy py-3 text-sm font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-45"
					>
						<ShoppingBag class="h-4 w-4" />
						Checkout Custom Box
					</button>
					<button
						type="button"
						disabled={selectedItems.length === 0}
						onclick={addHamperToCart}
						class="w-full rounded-full border border-burgundy/30 bg-cream/60 py-2.5 text-xs font-semibold text-burgundy hover:bg-cream disabled:opacity-45"
					>
						Add Selection to Cart
					</button>
					<a
						href={whatsappBuilderUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="flex w-full items-center justify-center gap-2 rounded-full border border-border py-2.5 text-xs font-semibold text-ink hover:bg-offwhite"
					>
						<MessageCircle class="h-3.5 w-3.5 text-burgundy" />
						Discuss Custom Box on WhatsApp
					</a>
				</div>
			</div>
		</div>
	</div>
</section>

