<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Check, Pencil, Plus, Search, Trash2, Upload, X } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { PRODUCT_CATEGORIES } from '#lib/config/brand';
	import { uploadImageToStorage } from '#lib/services/storage-upload';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatINR, slugify } from '#lib/utils/format';
	import type { Product } from '#lib/types';
	import ProductVisual from '#lib/components/ui/ProductVisual.svelte';

	let { data }: PageProps = $props();

	let search = $state('');
	let categoryTab = $state('All');
	let stockFilter = $state<'all' | 'low' | 'out' | 'hidden'>('all');

	// Inline quick-edit drafts keyed by product ID
	let priceDrafts = $state<Record<string, number>>({});
	let stockDrafts = $state<Record<string, number>>({});
	let inlineSavingId = $state<string | null>(null);

	let editingId = $state<string | null>(null);
	let showModal = $state(false);
	let saving = $state(false);
	let uploading = $state(false);

	// Form state
	let name = $state('');
	let slug = $state('');
	let flavour = $state('Chocolate');
	let weight = $state('100g');
	let category = $state('Mini Cookies');
	let price = $state(89);
	let stock = $state(25);
	let description = $state('');
	let images = $state<string[]>([]);
	let manualImageUrl = $state('');
	let active = $state(true);
	let featured = $state(false);
	let bestseller = $state(false);

	let categories = $derived(['All', ...PRODUCT_CATEGORIES]);

	let filteredProducts = $derived(
		data.products.filter((p) => {
			if (categoryTab !== 'All' && p.category !== categoryTab) return false;
			if (stockFilter === 'low' && p.stock > 5) return false;
			if (stockFilter === 'out' && p.stock > 0) return false;
			if (stockFilter === 'hidden' && p.active) return false;
			const q = search.trim().toLowerCase();
			if (!q) return true;
			return `${p.name} ${p.flavour} ${p.weight} ${p.category}`.toLowerCase().includes(q);
		})
	);

	function openNewModal() {
		editingId = null;
		name = '';
		slug = '';
		flavour = 'Chocolate';
		weight = '100g';
		category = 'Mini Cookies';
		price = 89;
		stock = 25;
		description = '';
		images = [];
		manualImageUrl = '';
		active = true;
		featured = false;
		bestseller = false;
		showModal = true;
	}

	function openEditModal(p: Product) {
		editingId = p.id;
		name = p.name;
		slug = p.slug;
		flavour = p.flavour;
		weight = p.weight;
		category = p.category;
		price = p.price;
		stock = p.stock;
		description = p.description;
		images = [...(p.images ?? [])];
		manualImageUrl = '';
		active = p.active;
		featured = p.featured;
		bestseller = Boolean(p.bestseller);
		showModal = true;
	}

	async function saveInlineRow(p: Product) {
		const nextPrice = Number(priceDrafts[p.id] ?? p.price);
		const nextStock = Number(stockDrafts[p.id] ?? p.stock);
		if (nextPrice <= 0 || nextStock < 0) {
			toast.error('Price must be > 0 and stock ≥ 0');
			return;
		}
		inlineSavingId = p.id;
		try {
			const res = await fetch(`/api/admin/products/${p.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ price: nextPrice, stock: nextStock })
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Update failed');
			delete priceDrafts[p.id];
			delete stockDrafts[p.id];
			toast.success(`Updated ${p.name} (${p.weight})`);
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Inline update failed');
		} finally {
			inlineSavingId = null;
		}
	}

	async function handleFileUpload(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = input.files;
		if (!files || files.length === 0) return;

		uploading = true;
		try {
			for (const file of Array.from(files)) {
				const url = await uploadImageToStorage(file, 'products');
				images = [...images, url];
			}
			toast.success('Image uploaded to Firebase Storage');
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Image upload failed');
		} finally {
			uploading = false;
			input.value = '';
		}
	}

	function addManualImage() {
		if (!manualImageUrl.trim()) return;
		images = [...images, manualImageUrl.trim()];
		manualImageUrl = '';
	}

	async function saveProduct(e: SubmitEvent) {
		e.preventDefault();
		saving = true;

		const finalSlug = slug.trim() || slugify(`${name}-${weight}`);
		const payload = {
			name: name.trim(),
			slug: finalSlug,
			description: description.trim(),
			flavour: flavour.trim(),
			weight: weight.trim(),
			price: Number(price),
			images,
			category: category.trim(),
			stock: Number(stock),
			active,
			featured,
			bestseller
		};

		try {
			const res = await fetch(
				editingId ? `/api/admin/products/${editingId}` : '/api/admin/products',
				{
					method: editingId ? 'PATCH' : 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(payload)
				}
			);
			const resJson = await res.json();
			if (!res.ok) throw new Error(resJson.error || 'Could not save product');
			toast.success(editingId ? 'Product updated' : 'Product created');
			showModal = false;
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Save failed');
		} finally {
			saving = false;
		}
	}

	async function quickToggle(p: Product, field: 'active' | 'featured' | 'bestseller') {
		try {
			const res = await fetch(`/api/admin/products/${p.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ [field]: !p[field] })
			});
			if (!res.ok) throw new Error('Update failed');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Toggle failed');
		}
	}

	async function deleteProduct(p: Product) {
		if (!confirm(`Delete "${p.name} (${p.weight})"?`)) return;
		try {
			const res = await fetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
			if (!res.ok) throw new Error('Delete failed');
			toast.success('Product deleted');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Delete failed');
		}
	}
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<div>
		<h1 class="font-serif text-3xl font-bold text-ink">Catalogue & Inventory</h1>
		<p class="text-sm text-muted">
			Inline-edit prices & stock, upload photography, and manage visibility across all packs.
		</p>
	</div>
	<button
		type="button"
		onclick={openNewModal}
		class="inline-flex items-center gap-2 rounded-full bg-burgundy px-5 py-2.5 text-xs font-semibold text-offwhite hover:bg-burgundy-dark"
	>
		<Plus class="h-4 w-4" />
		Add New Product
	</button>
</div>

<!-- Category Tabs -->
<div class="mt-6 flex flex-wrap gap-2">
	{#each categories as cat}
		<button
			type="button"
			onclick={() => (categoryTab = cat)}
			class="rounded-full px-4 py-1.5 text-xs font-semibold transition-colors {categoryTab === cat
				? 'bg-burgundy text-offwhite'
				: 'border border-border bg-white text-ink hover:bg-cream'}"
		>
			{cat}
		</button>
	{/each}
</div>

<div class="mt-4 rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="relative w-full max-w-md">
			<Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
			<input
				type="search"
				bind:value={search}
				placeholder="Search by product, flavour, or pack weight..."
				class="w-full rounded-xl border border-border bg-offwhite py-2 pr-4 pl-10 text-sm"
			/>
		</div>

		<div class="flex flex-wrap items-center gap-2 text-xs">
			{#each [
				['all', 'All SKUs'],
				['low', 'Low Stock (≤5)'],
				['out', 'Out of Stock'],
				['hidden', 'Hidden']
			] as [key, label]}
				<button
					type="button"
					onclick={() => (stockFilter = key as typeof stockFilter)}
					class="rounded-lg border px-3 py-1.5 font-semibold {stockFilter === key
						? 'border-burgundy bg-cream text-burgundy'
						: 'border-border bg-offwhite text-muted'}"
				>
					{label}
				</button>
			{/each}
		</div>
	</div>

	<div class="mt-4 overflow-x-auto">
		<table class="w-full text-left text-xs">
			<thead class="border-b border-border text-muted uppercase">
				<tr>
					<th class="py-3 pr-3">Product</th>
					<th class="py-3 pr-3">Flavour / Pack</th>
					<th class="py-3 pr-3">Price (₹)</th>
					<th class="py-3 pr-3">Stock</th>
					<th class="py-3 pr-3">Visibility</th>
					<th class="py-3 pr-3">Tags</th>
					<th class="py-3 text-right">Actions</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border/70">
				{#each filteredProducts as prod (prod.id)}
					{@const hasInlineChanges =
						(priceDrafts[prod.id] !== undefined && priceDrafts[prod.id] !== prod.price) ||
						(stockDrafts[prod.id] !== undefined && stockDrafts[prod.id] !== prod.stock)}
					<tr class="hover:bg-offwhite/60">
						<td class="py-3 pr-3">
							<div class="flex items-center gap-3">
								<div class="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-border">
									<ProductVisual
										images={prod.images}
										name={prod.name}
										flavour={prod.flavour}
										weight={prod.weight}
										category={prod.category}
										class="h-full w-full"
									/>
								</div>
								<div>
									<p class="font-semibold text-ink">{prod.name}</p>
									<p class="text-xs text-muted">{prod.category}</p>
								</div>
							</div>
						</td>
						<td class="py-3 pr-3">
							<span class="font-semibold text-ink">{prod.flavour}</span>
							<span class="ml-1 rounded bg-cream px-1.5 py-0.5 text-xs font-medium">
								{prod.weight}
							</span>
						</td>
						<td class="py-3 pr-3">
							<input
								type="number"
								min="1"
								value={priceDrafts[prod.id] ?? prod.price}
								oninput={(e) =>
									(priceDrafts[prod.id] = Number((e.currentTarget as HTMLInputElement).value))}
								aria-label="Price for {prod.name}"
								class="w-20 rounded-lg border border-border bg-offwhite px-2 py-1 font-bold text-burgundy"
							/>
						</td>
						<td class="py-3 pr-3">
							<input
								type="number"
								min="0"
								value={stockDrafts[prod.id] ?? prod.stock}
								oninput={(e) =>
									(stockDrafts[prod.id] = Number((e.currentTarget as HTMLInputElement).value))}
								aria-label="Stock for {prod.name}"
								class="w-16 rounded-lg border border-border px-2 py-1 font-semibold {prod.stock <= 5
									? 'bg-rose-50 text-rose-800'
									: 'bg-offwhite text-ink'}"
							/>
						</td>
						<td class="py-3 pr-3">
							<button
								type="button"
								onclick={() => quickToggle(prod, 'active')}
								class="rounded-full px-2.5 py-0.5 font-semibold {prod.active
									? 'bg-emerald-100 text-emerald-900'
									: 'bg-stone-200 text-stone-700'}"
							>
								{prod.active ? 'Active' : 'Hidden'}
							</button>
						</td>
						<td class="py-3 pr-3">
							<div class="flex flex-wrap gap-1">
								<button
									type="button"
									onclick={() => quickToggle(prod, 'featured')}
									class="rounded-full px-2 py-0.5 text-xs font-semibold {prod.featured
										? 'bg-gold/40 text-ink'
										: 'bg-stone-100 text-muted'}"
								>
									Featured
								</button>
								<button
									type="button"
									onclick={() => quickToggle(prod, 'bestseller')}
									class="rounded-full px-2 py-0.5 text-xs font-semibold {prod.bestseller
										? 'bg-burgundy text-offwhite'
										: 'bg-stone-100 text-muted'}"
								>
									Bestseller
								</button>
							</div>
						</td>
						<td class="py-3 text-right">
							<div class="inline-flex items-center gap-1.5">
								{#if hasInlineChanges}
									<button
										type="button"
										disabled={inlineSavingId === prod.id}
										onclick={() => saveInlineRow(prod)}
										class="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
									>
										<Check class="h-3 w-3" />
										Save
									</button>
								{/if}
								<button
									type="button"
									onclick={() => openEditModal(prod)}
									class="rounded-lg p-1.5 text-burgundy hover:bg-cream"
									aria-label="Edit {prod.name}"
								>
									<Pencil class="h-4 w-4" />
								</button>
								<button
									type="button"
									onclick={() => deleteProduct(prod)}
									class="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"
									aria-label="Delete {prod.name}"
								>
									<Trash2 class="h-4 w-4" />
								</button>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<!-- Product Create / Edit Modal -->
{#if showModal}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs">
		<div class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-border bg-white p-6 shadow-2xl sm:p-8">
			<div class="flex items-center justify-between border-b border-border pb-4">
				<h2 class="font-serif text-2xl font-bold text-ink">
					{editingId ? 'Edit Product' : 'Add New Product'}
				</h2>
				<button
					type="button"
					onclick={() => (showModal = false)}
					class="rounded-full p-1 text-muted hover:bg-cream"
				>
					<X class="h-5 w-5" />
				</button>
			</div>

			<form onsubmit={saveProduct} class="mt-5 space-y-4">
				<div class="grid gap-4 sm:grid-cols-2">
					<div>
						<label for="p-name" class="block text-xs font-semibold uppercase text-muted">
							Product Name *
						</label>
						<input
							id="p-name"
							type="text"
							bind:value={name}
							oninput={() => {
								if (!editingId) slug = slugify(`${name}-${weight}`);
							}}
							required
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					<div>
						<label for="p-slug" class="block text-xs font-semibold uppercase text-muted">
							URL Slug *
						</label>
						<input
							id="p-slug"
							type="text"
							bind:value={slug}
							disabled={Boolean(editingId)}
							required
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm disabled:opacity-60"
						/>
					</div>
					<div>
						<label for="p-flav" class="block text-xs font-semibold uppercase text-muted">
							Flavour *
						</label>
						<input
							id="p-flav"
							type="text"
							bind:value={flavour}
							required
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					<div>
						<label for="p-weight" class="block text-xs font-semibold uppercase text-muted">
							Pack Size / Weight *
						</label>
						<input
							id="p-weight"
							type="text"
							bind:value={weight}
							required
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					<div>
						<label for="p-cat" class="block text-xs font-semibold uppercase text-muted">
							Category *
						</label>
						<select
							id="p-cat"
							bind:value={category}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						>
							{#each PRODUCT_CATEGORIES as cat}
								<option value={cat}>{cat}</option>
							{/each}
						</select>
					</div>
					<div class="grid grid-cols-2 gap-3">
						<div>
							<label for="p-price" class="block text-xs font-semibold uppercase text-muted">
								Price (₹) *
							</label>
							<input
								id="p-price"
								type="number"
								min="1"
								step="1"
								bind:value={price}
								required
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
						<div>
							<label for="p-stock" class="block text-xs font-semibold uppercase text-muted">
								Stock *
							</label>
							<input
								id="p-stock"
								type="number"
								min="0"
								bind:value={stock}
								required
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
					</div>
				</div>

				<div>
					<label for="p-desc" class="block text-xs font-semibold uppercase text-muted">
						Description *
					</label>
					<textarea
						id="p-desc"
						bind:value={description}
						rows="3"
						required
						class="mt-1 w-full rounded-xl border border-border bg-offwhite p-3 text-sm"
					></textarea>
				</div>

				<!-- Product Images -->
				<div class="rounded-2xl border border-border bg-cream/40 p-4">
					<p class="text-xs font-semibold uppercase text-muted">Product Images</p>
					<div class="mt-2 flex flex-wrap items-center gap-3">
						<label class="inline-flex cursor-pointer items-center gap-2 rounded-full bg-burgundy px-4 py-2 text-xs font-semibold text-offwhite hover:bg-burgundy-dark">
							<Upload class="h-3.5 w-3.5" />
							{uploading ? 'Uploading...' : 'Upload Photo (Blaze Storage)'}
							<input
								type="file"
								accept="image/*"
								multiple
								onchange={handleFileUpload}
								class="hidden"
							/>
						</label>

						<div class="flex flex-1 gap-2">
							<input
								type="text"
								bind:value={manualImageUrl}
								placeholder="Paste https://... or /images/photo.jpg"
								class="flex-1 rounded-xl border border-border bg-white px-3 py-1.5 text-xs"
							/>
							<button
								type="button"
								onclick={addManualImage}
								class="rounded-xl border border-border bg-white px-3 py-1.5 text-xs font-semibold"
							>
								Add Path / URL
							</button>
						</div>
					</div>

					{#if images.length > 0}
						<div class="mt-3 flex flex-wrap gap-3">
							{#each images as img, i}
								<div class="relative h-16 w-16 overflow-hidden rounded-xl border border-border bg-white">
									<img src={img} alt="Product upload {i + 1}" class="h-full w-full object-cover" />
									<button
										type="button"
										onclick={() => (images = images.filter((_, idx) => idx !== i))}
										class="absolute top-0.5 right-0.5 rounded-full bg-ink/75 p-0.5 text-white"
										aria-label="Remove image"
									>
										<X class="h-3 w-3" />
									</button>
								</div>
							{/each}
						</div>
					{/if}
				</div>

				<div class="flex flex-wrap gap-6 pt-1 text-xs font-semibold text-ink">
					<label class="inline-flex items-center gap-2">
						<input type="checkbox" bind:checked={active} class="accent-burgundy" />
						Active (Visible in Store)
					</label>
					<label class="inline-flex items-center gap-2">
						<input type="checkbox" bind:checked={featured} class="accent-burgundy" />
						Featured
					</label>
					<label class="inline-flex items-center gap-2">
						<input type="checkbox" bind:checked={bestseller} class="accent-burgundy" />
						Bestseller
					</label>
				</div>

				<div class="flex justify-end gap-3 border-t border-border pt-4">
					<button
						type="button"
						onclick={() => (showModal = false)}
						class="rounded-full border border-border px-5 py-2 text-xs font-semibold"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={saving || uploading}
						class="rounded-full bg-burgundy px-6 py-2 text-xs font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
					>
						{saving ? 'Saving...' : editingId ? 'Update Product' : 'Create Product'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
