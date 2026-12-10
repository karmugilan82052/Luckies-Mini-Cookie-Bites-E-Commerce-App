<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import {
		ArrowLeft,
		Check,
		Minus,
		Plus,
		ShoppingBag,
		Star,
		Zap
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { cart } from '#lib/stores/cart.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatDate, formatINR } from '#lib/utils/format';
	import ProductVisual from '#lib/components/ui/ProductVisual.svelte';
	import ProductCard from '#lib/components/shop/ProductCard.svelte';

	let { data }: PageProps = $props();

	let selectedImageIndex = $state(0);
	let quantity = $state(1);

	let reviewRating = $state(5);
	let reviewComment = $state('');
	let submittingReview = $state(false);

	$effect(() => {
		// Reset image index & quantity when navigating between products
		data.product.id;
		selectedImageIndex = 0;
		quantity = 1;
	});

	let activeImages = $derived(
		data.product.images?.length > 0
			? [
					data.product.images[selectedImageIndex] ?? data.product.images[0],
					...data.product.images.filter((_, idx) => idx !== selectedImageIndex)
				]
			: []
	);

	function addToCart() {
		if (data.product.stock <= 0) return;
		const ok = cart.addItem(data.product, quantity);
		if (ok) {
			toast.success(`Added ${quantity} × ${data.product.name} (${data.product.weight}) to cart`);
			cart.open();
		}
	}

	async function buyNow() {
		if (data.product.stock <= 0) return;
		cart.addItem(data.product, quantity);
		if (!data.user) {
			toast.info('Please sign in or register to complete your purchase.');
			await goto('/account?next=%2Fcheckout');
			return;
		}
		await goto('/checkout');
	}

	async function submitReview(e: SubmitEvent) {
		e.preventDefault();
		if (!reviewComment.trim()) return;
		submittingReview = true;
		try {
			const res = await fetch('/api/reviews', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					productId: data.product.id,
					rating: reviewRating,
					comment: reviewComment.trim()
				})
			});
			const payload = await res.json();
			if (!res.ok) {
				throw new Error(payload.error || 'Could not submit review');
			}
			toast.success('Thank you! Your review has been published.');
			reviewComment = '';
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Failed to post review');
		} finally {
			submittingReview = false;
		}
	}

	let jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'Product',
			name: `${data.product.name} (${data.product.weight})`,
			description: data.product.description,
			brand: {
				'@type': 'Brand',
				name: BRAND.name
			},
			image: data.product.images?.length ? data.product.images : undefined,
			offers: {
				'@type': 'Offer',
				priceCurrency: 'INR',
				price: data.product.price,
				availability:
					data.product.stock > 0
						? 'https://schema.org/InStock'
						: 'https://schema.org/OutOfStock'
			}
		}).replace(/</g, '\\u003c')
	);
</script>

<svelte:head>
	<title>{data.product.name} ({data.product.weight}) | {BRAND.name}</title>
	<meta name="description" content={data.product.description} />
	<meta property="og:title" content="{data.product.name} ({data.product.weight}) — {BRAND.name}" />
	<meta property="og:description" content={data.product.description} />
	{@html `<script type="application/ld+json">${jsonLd}<\/script>`}
</svelte:head>

<section class="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
	<a
		href="/shop"
		class="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-burgundy hover:underline"
	>
		<ArrowLeft class="h-3.5 w-3.5" />
		Back to Shop
	</a>

	<div class="mt-6 grid gap-10 lg:grid-cols-12">
		<!-- Image Gallery -->
		<div class="lg:col-span-6">
			<div class="overflow-hidden rounded-3xl border border-border bg-white shadow-(--shadow-card)">
				<ProductVisual
					images={activeImages}
					name={data.product.name}
					flavour={data.product.flavour}
					weight={data.product.weight}
					category={data.product.category}
					priority={true}
					class="aspect-square w-full"
				/>
			</div>

			{#if data.product.images && data.product.images.length > 1}
				<div class="mt-4 grid grid-cols-4 gap-3">
					{#each data.product.images as img, idx}
						<button
							type="button"
							onclick={() => (selectedImageIndex = idx)}
							class="overflow-hidden rounded-xl border-2 transition-all {selectedImageIndex === idx
								? 'border-burgundy'
								: 'border-border opacity-75 hover:opacity-100'}"
						>
							<img
								src={img}
								alt="{data.product.name} thumbnail {idx + 1}"
								loading="lazy"
								class="aspect-square w-full object-cover"
							/>
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<!-- Product Info -->
		<div class="flex flex-col lg:col-span-6">
			<div class="flex flex-wrap items-center gap-2">
				<span class="rounded-full bg-cream px-3 py-1 text-xs font-semibold text-burgundy">
					{data.product.category}
				</span>
				<span class="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted">
					Flavour: {data.product.flavour}
				</span>
				<span class="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted">
					Pack Size: {data.product.weight}
				</span>
			</div>

			<h1 class="mt-4 font-serif text-4xl font-bold text-ink sm:text-5xl">
				{data.product.name}
			</h1>

			<div class="mt-4 flex items-baseline gap-4">
				<span class="text-3xl font-bold text-burgundy">{formatINR(data.product.price)}</span>
				<span
					class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold {data.product
						.stock > 0
						? 'bg-emerald-50 text-emerald-800'
						: 'bg-rose-50 text-rose-800'}"
				>
					{#if data.product.stock > 0}
						<Check class="h-3.5 w-3.5" />
						In Stock ({data.product.stock} available)
					{:else}
						Out of Stock
					{/if}
				</span>
			</div>

			<p class="mt-6 text-base leading-relaxed text-muted">
				{data.product.description}
			</p>

			<!-- Quantity + CTA -->
			<div class="mt-8 border-t border-border pt-6">
				<div class="flex flex-wrap items-center gap-4">
					<div>
						<label for="qty-display" class="block text-xs font-semibold uppercase text-muted">
							Quantity
						</label>
						<div class="mt-1.5 inline-flex items-center rounded-full border border-border bg-white px-2 py-1">
							<button
								type="button"
								disabled={quantity <= 1}
								onclick={() => (quantity = Math.max(1, quantity - 1))}
								class="p-2 text-ink disabled:opacity-30"
								aria-label="Decrease quantity"
							>
								<Minus class="h-4 w-4" />
							</button>
							<span id="qty-display" class="min-w-10 text-center text-sm font-bold">
								{quantity}
							</span>
							<button
								type="button"
								disabled={quantity >= data.product.stock}
								onclick={() => (quantity = Math.min(data.product.stock, quantity + 1))}
								class="p-2 text-ink disabled:opacity-30"
								aria-label="Increase quantity"
							>
								<Plus class="h-4 w-4" />
							</button>
						</div>
					</div>
				</div>

				<div class="mt-6 grid gap-3 sm:grid-cols-2">
					<button
						type="button"
						disabled={data.product.stock <= 0}
						onclick={addToCart}
						class="inline-flex items-center justify-center gap-2 rounded-full bg-burgundy px-6 py-3.5 text-sm font-semibold text-offwhite transition-all hover:bg-burgundy-dark disabled:cursor-not-allowed disabled:bg-stone-300"
					>
						<ShoppingBag class="h-4 w-4" />
						Add to Cart
					</button>
					<button
						type="button"
						disabled={data.product.stock <= 0}
						onclick={buyNow}
						class="inline-flex items-center justify-center gap-2 rounded-full border border-burgundy bg-cream px-6 py-3.5 text-sm font-semibold text-burgundy transition-all hover:bg-gold/25 disabled:cursor-not-allowed disabled:opacity-50"
					>
						<Zap class="h-4 w-4" />
						Buy Now
					</button>
				</div>
			</div>
		</div>
	</div>

	<!-- Customer Reviews -->
	<div class="mt-16 border-t border-border pt-12">
		<div class="grid gap-10 lg:grid-cols-12">
			<div class="lg:col-span-7">
				<h2 class="font-serif text-3xl font-bold text-ink">Customer Reviews</h2>
				{#if data.reviews.length === 0}
					<p class="mt-3 text-sm text-muted">
						No customer reviews for this pack yet. Be the first verified customer to share your
						feedback!
					</p>
				{:else}
					<div class="mt-6 space-y-4">
						{#each data.reviews as review (review.id)}
							<div class="rounded-2xl border border-border bg-white p-5">
								<div class="flex items-center justify-between">
									<div class="flex items-center gap-1 text-gold-dark">
										{#each Array(review.rating) as _}
											<Star class="h-4 w-4 fill-current" />
										{/each}
									</div>
									<span class="text-xs text-muted">{formatDate(review.createdAt)}</span>
								</div>
								<p class="mt-2.5 text-sm text-ink">{review.comment}</p>
								<p class="mt-2 text-xs font-semibold text-burgundy">— {review.customerName}</p>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<div class="lg:col-span-5">
				<div class="rounded-2xl border border-border bg-cream/55 p-6">
					<h3 class="font-serif text-2xl font-bold text-ink">Write a Review</h3>
					{#if data.user}
						<form onsubmit={submitReview} class="mt-4 space-y-4">
							<div>
								<label for="rating" class="block text-xs font-semibold uppercase text-muted">
									Rating
								</label>
								<select
									id="rating"
									bind:value={reviewRating}
									class="mt-1.5 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm"
								>
									<option value={5}>5 Stars — Excellent</option>
									<option value={4}>4 Stars — Very Good</option>
									<option value={3}>3 Stars — Good</option>
									<option value={2}>2 Stars — Fair</option>
									<option value={1}>1 Star — Needs Improvement</option>
								</select>
							</div>
							<div>
								<label for="comment" class="block text-xs font-semibold uppercase text-muted">
									Your Feedback
								</label>
								<textarea
									id="comment"
									bind:value={reviewComment}
									rows="3"
									required
									minlength="5"
									placeholder="Share your experience with this pack..."
									class="mt-1.5 w-full rounded-xl border border-border bg-white p-3 text-sm"
								></textarea>
							</div>
							<button
								type="submit"
								disabled={submittingReview}
								class="w-full rounded-full bg-burgundy px-5 py-2.5 text-sm font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
							>
								{submittingReview ? 'Submitting...' : 'Submit Review'}
							</button>
						</form>
					{:else}
						<p class="mt-2 text-sm text-muted">
							Please <a href="/account" class="font-semibold text-burgundy underline">sign in</a> to
							leave a verified review.
						</p>
					{/if}
				</div>
			</div>
		</div>
	</div>

	<!-- Related Products -->
	{#if data.relatedProducts.length > 0}
		<div class="mt-16 border-t border-border pt-12">
			<h2 class="font-serif text-3xl font-bold text-ink">Related Products</h2>
			<div class="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
				{#each data.relatedProducts as item (item.id)}
					<ProductCard product={item} />
				{/each}
			</div>
		</div>
	{/if}
</section>

