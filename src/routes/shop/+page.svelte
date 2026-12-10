<script lang="ts">
	import { Search, SlidersHorizontal, RotateCcw, Cookie } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { groupProductsByFlavour } from '#lib/utils/catalogue';
	import ProductCard from '#lib/components/shop/ProductCard.svelte';
	import FlavourGroupCard from '#lib/components/shop/FlavourGroupCard.svelte';

	let { data }: PageProps = $props();

	let searchQuery = $state('');
	let selectedFlavour = $state('All');
	let selectedWeight = $state('All');
	let selectedCategory = $state('All');
	let sortBy = $state('featured');
	let inStockOnly = $state(false);

	$effect(() => {
		searchQuery = data.initialQuery.q;
		selectedFlavour = data.initialQuery.flavour;
		selectedWeight = data.initialQuery.weight;
		selectedCategory = data.initialQuery.category;
		sortBy = data.initialQuery.sort;
	});

	let flavours = $derived([
		'All',
		...Array.from(new Set(data.products.map((p) => p.flavour).filter(Boolean)))
	]);

	let weights = $derived([
		'All',
		...Array.from(new Set(data.products.map((p) => p.weight).filter(Boolean)))
	]);

	let categories = $derived([
		'All',
		...Array.from(new Set(data.products.map((p) => p.category).filter(Boolean)))
	]);

	let filteredProducts = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		const list = data.products.filter((p) => {
			if (selectedFlavour !== 'All' && p.flavour !== selectedFlavour) return false;
			if (selectedWeight !== 'All' && p.weight !== selectedWeight) return false;
			if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
			if (inStockOnly && p.stock <= 0) return false;
			if (q) {
				const haystack = `${p.name} ${p.flavour} ${p.weight} ${p.category} ${p.description}`.toLowerCase();
				if (!haystack.includes(q)) return false;
			}
			return true;
		});

		return [...list].sort((a, b) => {
			if (sortBy === 'price-asc') return a.price - b.price;
			if (sortBy === 'price-desc') return b.price - a.price;
			if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
			// Default: featured/bestseller first, then price ascending
			const scoreA = (a.bestseller ? 2 : 0) + (a.featured ? 1 : 0);
			const scoreB = (b.bestseller ? 2 : 0) + (b.featured ? 1 : 0);
			if (scoreB !== scoreA) return scoreB - scoreA;
			return a.price - b.price;
		});
	});

	let groupedMode = $derived(selectedWeight === 'All' && sortBy === 'featured');
	let groupedProducts = $derived(groupProductsByFlavour(filteredProducts));

	function resetFilters() {
		searchQuery = '';
		selectedFlavour = 'All';
		selectedWeight = 'All';
		selectedCategory = 'All';
		sortBy = 'featured';
		inStockOnly = false;
	}
</script>

<svelte:head>
	<title>Shop | {BRAND.name}</title>
	<meta
		name="description"
		content="Browse all {BRAND.name} flavours, pack sizes (50g, 100g, 250g, 500g), chocolate dips, takeaway packs, and custom gift hampers."
	/>
</svelte:head>

<section class="bakery-band border-b border-border py-12">
	<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
		<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">Our Collection</p>
		<h1 class="mt-2 font-serif text-4xl font-bold text-ink sm:text-5xl">Shop Mini Cookie Bites</h1>
		<p class="mt-2 max-w-2xl text-sm text-muted">
			Filter by flavour, pack size, category, or price to find your favourites.
		</p>
	</div>
</section>

<section class="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
	<!-- Filter & Search Bar -->
	<div class="rounded-2xl border border-border bg-white p-4 shadow-(--shadow-card) sm:p-5">
		<div class="grid gap-3 md:grid-cols-12">
			<div class="relative md:col-span-4">
				<Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
				<input
					type="search"
					bind:value={searchQuery}
					placeholder="Search flavours, packs, gift boxes..."
					aria-label="Search products"
					class="w-full rounded-xl border border-border bg-offwhite py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-muted focus:border-burgundy focus:outline-none"
				/>
			</div>

			<div class="md:col-span-2">
				<select
					bind:value={selectedCategory}
					aria-label="Filter by category"
					class="w-full rounded-xl border border-border bg-offwhite px-3 py-2.5 text-sm text-ink focus:border-burgundy focus:outline-none"
				>
					{#each categories as cat}
						<option value={cat}>{cat === 'All' ? 'All Categories' : cat}</option>
					{/each}
				</select>
			</div>

			<div class="md:col-span-2">
				<select
					bind:value={selectedFlavour}
					aria-label="Filter by flavour"
					class="w-full rounded-xl border border-border bg-offwhite px-3 py-2.5 text-sm text-ink focus:border-burgundy focus:outline-none"
				>
					{#each flavours as flav}
						<option value={flav}>{flav === 'All' ? 'All Flavours' : flav}</option>
					{/each}
				</select>
			</div>

			<div class="md:col-span-2">
				<select
					bind:value={selectedWeight}
					aria-label="Filter by pack size"
					class="w-full rounded-xl border border-border bg-offwhite px-3 py-2.5 text-sm text-ink focus:border-burgundy focus:outline-none"
				>
					{#each weights as w}
						<option value={w}>{w === 'All' ? 'All Pack Sizes' : w}</option>
					{/each}
				</select>
			</div>

			<div class="md:col-span-2">
				<select
					bind:value={sortBy}
					aria-label="Sort products"
					class="w-full rounded-xl border border-border bg-offwhite px-3 py-2.5 text-sm text-ink focus:border-burgundy focus:outline-none"
				>
					<option value="featured">Sort: Featured</option>
					<option value="price-asc">Price: Low to High</option>
					<option value="price-desc">Price: High to Low</option>
					<option value="name-asc">Name: A to Z</option>
				</select>
			</div>
		</div>

		<div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
			<div class="flex items-center gap-4">
				<label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
					<input
						type="checkbox"
						bind:checked={inStockOnly}
						class="h-4 w-4 rounded border-border accent-burgundy"
					/>
					In stock only
				</label>
				<span class="inline-flex items-center gap-1.5 text-xs text-muted">
					<SlidersHorizontal class="h-3.5 w-3.5" />
					Showing {filteredProducts.length} of {data.products.length} items
				</span>
			</div>

			<button
				type="button"
				onclick={resetFilters}
				class="inline-flex items-center gap-1.5 text-xs font-semibold text-burgundy hover:underline"
			>
				<RotateCcw class="h-3.5 w-3.5" />
				Reset filters
			</button>
		</div>
	</div>

	<!-- Product Grid -->
	{#if filteredProducts.length === 0}
		<div class="mt-12 flex flex-col items-center justify-center rounded-3xl border border-border bg-cream/35 px-6 py-16 text-center">
			<Cookie class="h-10 w-10 text-burgundy/60" />
			<h2 class="mt-4 font-serif text-2xl font-bold text-ink">No matching products found</h2>
			<p class="mt-1.5 max-w-md text-sm text-muted">
				Try clearing one of your flavour, pack size, or search filters to view the full catalogue.
			</p>
			<button
				type="button"
				onclick={resetFilters}
				class="mt-6 rounded-full bg-burgundy px-6 py-2.5 text-sm font-semibold text-offwhite hover:bg-burgundy-dark"
			>
				Clear All Filters
			</button>
		</div>
	{:else if groupedMode}
		<div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
			{#each groupedProducts as group (group.key)}
				<FlavourGroupCard {group} />
			{/each}
		</div>
	{:else}
		<div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
			{#each filteredProducts as product (product.id)}
				<ProductCard {product} />
			{/each}
		</div>
	{/if}
</section>

