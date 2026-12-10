<script lang="ts">
	import { ShoppingBag, Check } from '@lucide/svelte';
	import type { Product } from '#lib/types';
	import { formatINR } from '#lib/utils/format';
	import { cart } from '#lib/stores/cart.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import ProductVisual from '#lib/components/ui/ProductVisual.svelte';

	interface Props {
		product: Product;
	}

	let { product }: Props = $props();
	let justAdded = $state(false);

	function handleAdd(e: MouseEvent) {
		e.preventDefault();
		e.stopPropagation();
		if (product.stock <= 0 || !product.active) return;

		const ok = cart.addItem(product, 1);
		if (ok) {
			justAdded = true;
			toast.success(`Added ${product.name} (${product.weight}) to cart`);
			setTimeout(() => {
				justAdded = false;
			}, 1400);
		}
	}
</script>

<article class="editorial-card group flex flex-col overflow-hidden rounded-2xl bg-white">
	<a href="/product/{product.slug}" class="relative block aspect-square overflow-hidden bg-cream/40">
		<ProductVisual
			images={product.images}
			name={product.name}
			flavour={product.flavour}
			weight={product.weight}
			category={product.category}
			class="h-full w-full"
		/>

		<div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
			{#if product.bestseller}
				<span
					class="rounded-full bg-burgundy px-3 py-0.5 text-[11px] font-semibold tracking-wide text-offwhite shadow-xs"
				>
					Bestseller
				</span>
			{:else if product.featured}
				<span
					class="rounded-full bg-gold px-3 py-0.5 text-[11px] font-semibold tracking-wide text-ink shadow-xs"
				>
					Featured
				</span>
			{/if}
		</div>

		{#if product.stock <= 0}
			<div
				class="absolute inset-0 flex items-center justify-center bg-ink/45 backdrop-blur-[1px]"
			>
				<span class="rounded-full bg-offwhite px-3.5 py-1 text-xs font-semibold text-burgundy">
					Out of Stock
				</span>
			</div>
		{/if}
	</a>

	<div class="flex flex-1 flex-col p-5">
		<div class="flex items-center justify-between gap-2 text-xs text-muted">
			<span class="font-semibold uppercase tracking-wider text-gold-dark">{product.flavour}</span>
			<span class="rounded-md border border-border bg-cream/65 px-2.5 py-0.5 font-semibold text-ink">
				{product.weight}
			</span>
		</div>

		<a href="/product/{product.slug}" class="mt-2 block">
			<h3 class="font-serif text-xl font-bold leading-snug text-ink transition-colors group-hover:text-burgundy">
				{product.name}
			</h3>
		</a>

		<p class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">
			{product.description}
		</p>

		<div class="mt-auto flex items-center justify-between gap-3 border-t border-border/60 pt-4">
			<div>
				<span class="text-lg font-bold text-burgundy">{formatINR(product.price)}</span>
				{#if product.stock > 0 && product.stock <= 5}
					<p class="text-[11px] font-medium text-amber-700">Only {product.stock} left</p>
				{/if}
			</div>

			<button
				type="button"
				disabled={product.stock <= 0}
				onclick={handleAdd}
				class="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold shadow-xs transition-all
					{product.stock <= 0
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
