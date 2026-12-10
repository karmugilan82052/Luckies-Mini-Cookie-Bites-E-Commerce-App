<script lang="ts">
	import { ShoppingBag, Check } from '@lucide/svelte';
	import type { ProductGroup } from '#lib/utils/catalogue';
	import { formatINR } from '#lib/utils/format';
	import { cart } from '#lib/stores/cart.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import ProductVisual from '#lib/components/ui/ProductVisual.svelte';

	interface Props {
		group: ProductGroup;
	}

	let { group }: Props = $props();
	let selectedId = $state('');
	let justAdded = $state(false);

	let activeProduct = $derived(
		group.variants.find((v) => v.id === selectedId) ?? group.defaultVariant
	);

	function handleAdd(e: MouseEvent) {
		e.preventDefault();
		e.stopPropagation();
		if (activeProduct.stock <= 0 || !activeProduct.active) return;

		const ok = cart.addItem(activeProduct, 1);
		if (ok) {
			justAdded = true;
			toast.success(`Added ${activeProduct.name} (${activeProduct.weight}) to cart`);
			setTimeout(() => {
				justAdded = false;
			}, 1400);
		}
	}
</script>

<article
	class="group flex flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-(--shadow-card) transition-all duration-300 hover:-translate-y-0.5 hover:shadow-(--shadow-elevated)"
>
	<a href="/product/{activeProduct.slug}" class="relative block aspect-square overflow-hidden">
		<ProductVisual
			images={activeProduct.images}
			name={activeProduct.name}
			flavour={activeProduct.flavour}
			weight={activeProduct.weight}
			category={activeProduct.category}
			class="h-full w-full"
		/>

		<div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
			{#if activeProduct.bestseller}
				<span
					class="rounded-full bg-burgundy px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-offwhite"
				>
					Bestseller
				</span>
			{:else if activeProduct.featured}
				<span
					class="rounded-full bg-gold/95 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-ink"
				>
					Featured
				</span>
			{/if}
		</div>

		{#if activeProduct.stock <= 0}
			<div class="absolute inset-0 flex items-center justify-center bg-ink/45 backdrop-blur-[1px]">
				<span class="rounded-full bg-offwhite px-3.5 py-1 text-xs font-semibold text-burgundy">
					Out of Stock
				</span>
			</div>
		{/if}
	</a>

	<div class="flex flex-1 flex-col p-4 sm:p-5">
		<div class="flex items-center justify-between gap-2 text-xs text-muted">
			<span class="font-medium uppercase tracking-wider text-burgundy/80">
				{activeProduct.flavour}
			</span>
			<span class="text-[11px] font-medium text-muted">{activeProduct.category}</span>
		</div>

		<a href="/product/{activeProduct.slug}" class="mt-1.5 block">
			<h3 class="font-serif text-xl font-semibold text-ink transition-colors group-hover:text-burgundy">
				{activeProduct.name}
			</h3>
		</a>

		{#if group.variants.length > 1}
			<div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Select pack size">
				{#each group.variants as variant (variant.id)}
					{@const isSelected = variant.id === activeProduct.id}
					<button
						type="button"
						onclick={() => (selectedId = variant.id)}
						class="rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors
							{isSelected
							? 'border-burgundy bg-burgundy text-offwhite'
							: variant.stock <= 0
								? 'border-border bg-stone-100 text-stone-400'
								: 'border-border bg-cream/60 text-ink hover:border-burgundy/50'}"
					>
						{variant.weight}
					</button>
				{/each}
			</div>
		{:else}
			<p class="mt-2">
				<span class="rounded-md bg-cream px-2 py-0.5 text-[11px] font-semibold text-ink">
					{activeProduct.weight}
				</span>
			</p>
		{/if}

		<p class="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted">
			{activeProduct.description}
		</p>

		<div class="mt-auto flex items-center justify-between gap-3 pt-4">
			<div>
				<span class="text-lg font-bold text-burgundy">{formatINR(activeProduct.price)}</span>
				{#if activeProduct.stock > 0 && activeProduct.stock <= 5}
					<p class="text-[11px] font-medium text-amber-700">Only {activeProduct.stock} left</p>
				{/if}
			</div>

			<button
				type="button"
				disabled={activeProduct.stock <= 0}
				onclick={handleAdd}
				class="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all
					{activeProduct.stock <= 0
					? 'cursor-not-allowed bg-stone-200 text-stone-500'
					: justAdded
						? 'bg-emerald-700 text-white'
						: 'bg-burgundy text-offwhite hover:bg-burgundy-dark active:scale-95'}"
			>
				{#if justAdded}
					<Check class="h-3.5 w-3.5" />
					Added
				{:else}
					<ShoppingBag class="h-3.5 w-3.5" />
					Add
				{/if}
			</button>
		</div>
	</div>
</article>

