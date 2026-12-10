<script lang="ts">
	import {
		ArrowRight,
		Gift,
		MessageCircle,
		Sparkles,
		Star,
		Cookie
	} from '@lucide/svelte';
	import InstagramIcon from '#lib/components/ui/InstagramIcon.svelte';
	import type { PageProps } from './$types';
	import {
		BRAND,
		INITIAL_FLAVOURS,
		INITIAL_PACK_SIZES,
		PRODUCT_CATEGORIES
	} from '#lib/config/brand';
	import { getFlavourAccent, formatINR } from '#lib/utils/format';
	import ProductCard from '#lib/components/shop/ProductCard.svelte';
	import ProductVisual from '#lib/components/ui/ProductVisual.svelte';

	let { data }: PageProps = $props();

	let activeHeroFlavour = $state<string>(INITIAL_FLAVOURS[0]);
	let activeHeroAccent = $derived(getFlavourAccent(activeHeroFlavour));

	const flavourPhotoMap: Record<string, string> = {
		Pista: '/images/cookie-pista.jpg',
		Badam: '/images/cookie-badam.jpg',
		Chocolate: '/images/cookie-chocolate.jpg',
		'Red Velvet': '/images/cookie-red-velvet.jpg',
		Coffee: '/images/cookie-coffee.jpg'
	};

	let activeHeroPhoto = $derived(flavourPhotoMap[activeHeroFlavour] ?? '/images/hero-cookies.jpg');

	const marqueeItems = [
		'Pista Mini Cookies',
		'Badam Mini Cookies',
		'Chocolate Mini Cookies',
		'Red Velvet Mini Cookies',
		'Coffee Mini Cookies',
		'Signature Chocolate Dips',
		'Nutella Dip Cups',
		'Celebration Gift Boxes',
		'Custom Gift Hampers'
	];
</script>

<svelte:head>
	<title>{BRAND.name} | {BRAND.tagline}</title>
	<meta
		name="description"
		content="{BRAND.name} — {BRAND.tagline} Shop Pista, Badam, Chocolate, Red Velvet, and Coffee mini cookie bites, dips, takeaway packs, and custom gift hampers."
	/>
	<meta property="og:title" content="{BRAND.name} — {BRAND.tagline}" />
	<meta
		property="og:description"
		content="Handcrafted mini cookies, chocolate dips, Nutella accompaniments, takeaway packs, and custom gift hampers."
	/>
	<meta property="og:type" content="website" />
	<meta property="og:image" content="/images/shop-logo.jpg" />
</svelte:head>

<!-- Hero Section -->
<section class="bakery-band relative overflow-hidden border-b border-border">
	<div class="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
		<div class="lg:col-span-6">
			<div
				class="inline-flex items-center gap-2 rounded-full border border-gold/65 bg-offwhite px-4 py-1.5 text-xs font-semibold tracking-wider uppercase text-burgundy shadow-xs"
			>
				<Sparkles class="h-3.5 w-3.5 text-gold-dark" />
				{BRAND.businessType}
			</div>

			<h1 class="mt-5 font-serif text-5xl leading-[1.03] font-bold text-ink sm:text-6xl lg:text-7xl">
				Tiny Bites,<br />
				<span class="text-burgundy italic">Big Happiness!</span>
			</h1>

			<p class="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
				Discover {BRAND.name} — bite-sized mini cookies in Pista, Badam, Chocolate, Red Velvet, and
				Coffee, paired with chocolate dips, Nutella cups, takeaway packs, and bespoke gift hampers.
			</p>

			<div class="mt-8 flex flex-wrap items-center gap-3.5">
				<a
					href="/shop"
					class="inline-flex items-center gap-2 rounded-full bg-burgundy px-7 py-3.5 text-sm font-semibold text-offwhite shadow-sm transition-all hover:bg-burgundy-dark active:scale-95"
				>
					Shop Now
					<ArrowRight class="h-4 w-4" />
				</a>
				<a
					href="/gift-boxes"
					class="inline-flex items-center gap-2 rounded-full border border-gold/80 bg-gold/25 px-6 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-gold/40"
				>
					<Gift class="h-4 w-4 text-burgundy" />
					Build a Gift Box
				</a>
				<a
					href="{BRAND.whatsappUrl}?text={encodeURIComponent('Hi Luckies Mini Cookie Bites! I would like to enquire about an order / custom gift hamper.')}"
					target="_blank"
					rel="noopener noreferrer"
					class="inline-flex items-center gap-2 rounded-full border border-burgundy/30 bg-offwhite px-6 py-3.5 text-sm font-semibold text-burgundy transition-colors hover:bg-white"
				>
					<MessageCircle class="h-4 w-4" />
					WhatsApp
				</a>
			</div>

			<!-- Transparent Pack Size Price Strip -->
			<div class="mt-10 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
				{#each INITIAL_PACK_SIZES as pack}
					<a
						href="/shop?weight={encodeURIComponent(pack.weight)}"
						class="editorial-card rounded-2xl bg-offwhite px-4 py-3 text-left"
					>
						<span class="block text-xs font-medium text-muted">{pack.weight} Pack</span>
						<span class="mt-0.5 block font-serif text-xl font-bold text-burgundy">
							From {formatINR(pack.price)}
						</span>
					</a>
				{/each}
			</div>
		</div>

		<!-- Hero Photographic & Interactive Tasting Showcase -->
		<div class="lg:col-span-6">
			{#if data.banners.length > 0 && data.banners[0].imageUrl}
				<div class="overflow-hidden rounded-3xl border border-gold/50 bg-white shadow-(--shadow-elevated)">
					<img
						src={data.banners[0].imageUrl}
						alt={data.banners[0].title || BRAND.name}
						class="aspect-4/3 w-full object-cover sm:aspect-5/4"
					/>
					{#if data.banners[0].title}
						<div class="border-t border-border bg-offwhite p-5">
							<p class="font-serif text-2xl font-bold text-ink">{data.banners[0].title}</p>
							{#if data.banners[0].subtitle}
								<p class="mt-1 text-xs text-muted">{data.banners[0].subtitle}</p>
							{/if}
						</div>
					{/if}
				</div>
			{:else}
				<div class="overflow-hidden rounded-3xl border border-gold/55 bg-burgundy text-offwhite shadow-(--shadow-elevated)">
					<!-- Lush Studio Hero Cookie Banner Image -->
					<div class="relative aspect-16/10 overflow-hidden bg-burgundy-dark">
						<img
							src="/images/hero-cookies.jpg"
							alt="{BRAND.name} assortment of Pista, Badam, Chocolate, Red Velvet, and Coffee mini cookies"
							class="h-full w-full object-cover"
						/>
						<div class="absolute inset-0 bg-gradient-to-t from-burgundy-dark/80 via-burgundy-dark/15 to-transparent"></div>
						<div class="absolute right-4 bottom-3 left-4 flex items-center justify-between gap-2">
							<span class="inline-flex items-center gap-1.5 rounded-full border border-gold/50 bg-burgundy-dark/85 px-3 py-1 text-[11px] font-semibold tracking-[0.18em] uppercase text-gold-light backdrop-blur-xs">
								<Cookie class="h-3.5 w-3.5" />
								Signature Tasting Menu
							</span>
							<a
								href="/shop?flavour={encodeURIComponent(activeHeroFlavour)}"
								class="rounded-full bg-gold px-4 py-1 text-xs font-bold text-ink shadow-sm transition-colors hover:bg-gold-light"
							>
								Shop →
							</a>
						</div>
					</div>

					<!-- Interactive Flavour Preview Strip -->
					<div class="p-5 sm:p-6">
						<div class="flex items-center gap-4 rounded-2xl border border-gold/30 bg-burgundy-dark/70 p-3.5">
							<img
								src={activeHeroPhoto}
								alt="{activeHeroFlavour} Mini Cookie Bites"
								class="h-16 w-16 shrink-0 rounded-xl border border-gold/40 object-cover"
							/>
							<div class="min-w-0 flex-1">
								<span class="text-[11px] font-semibold uppercase tracking-widest text-gold-light">
									{activeHeroAccent.label}
								</span>
								<p class="truncate font-serif text-2xl font-bold text-offwhite">
									{activeHeroFlavour} Bites
								</p>
							</div>
							<a
								href="/shop?flavour={encodeURIComponent(activeHeroFlavour)}"
								class="shrink-0 rounded-full border border-gold/50 px-3.5 py-1.5 text-xs font-semibold text-gold-light transition-colors hover:bg-gold hover:text-ink"
							>
								Explore
							</a>
						</div>

						<div class="mt-4 flex flex-wrap gap-2">
							{#each INITIAL_FLAVOURS as flavour}
								{@const selected = activeHeroFlavour === flavour}
								<button
									type="button"
									onclick={() => (activeHeroFlavour = flavour)}
									class="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all {selected
										? 'border-gold bg-cream text-ink shadow-xs'
										: 'border-cream/20 bg-burgundy-dark/45 text-cream/90 hover:border-gold/50'}"
								>
									{flavour} {selected ? '✦' : ''}
								</button>
							{/each}
						</div>
					</div>
				</div>
			{/if}
		</div>
	</div>
</section>

<!-- Editorial Brand Marquee Ribbon -->
<div class="overflow-hidden border-b border-gold/35 bg-burgundy-dark py-3 text-cream">
	<div class="animate-marquee items-center gap-6 text-xs font-semibold tracking-[0.2em] uppercase">
		{#each [...marqueeItems, ...marqueeItems] as item}
			<span class="whitespace-nowrap">{item}</span>
			<span class="text-gold-light" aria-hidden="true">✦</span>
		{/each}
	</div>
</div>

<!-- Category Explorer Strip -->
<section class="border-b border-border bg-white py-6">
	<div class="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2.5 px-4 sm:px-6 lg:px-8">
		{#each PRODUCT_CATEGORIES as cat}
			<a
				href="/shop?category={encodeURIComponent(cat)}"
				class="rounded-full border border-border bg-offwhite px-4 py-2 text-xs font-semibold text-ink transition-all hover:border-burgundy hover:bg-burgundy hover:text-offwhite"
			>
				{cat}
			</a>
		{/each}
	</div>
</section>

<!-- Popular Flavours -->
<section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
	<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">Signature Palette</p>
			<h2 class="mt-1.5 font-serif text-3xl font-bold text-ink sm:text-4xl">Popular Flavours</h2>
		</div>
		<a href="/shop" class="text-sm font-semibold text-burgundy hover:underline">
			View full catalogue →
		</a>
	</div>

	<div class="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
		{#each INITIAL_FLAVOURS as flavour}
			{@const accent = getFlavourAccent(flavour)}
			{@const photo = flavourPhotoMap[flavour] ?? '/images/hero-cookies.jpg'}
			<a
				href="/shop?flavour={encodeURIComponent(flavour)}"
				class="editorial-card group flex flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5"
				style="background-color: {accent.bg};"
			>
				<div class="flex items-center justify-between gap-2">
					<span class="text-[11px] font-semibold tracking-wider uppercase text-burgundy/85">
						{accent.label}
					</span>
				</div>

				<div class="my-4 overflow-hidden rounded-xl border border-white/80 bg-white shadow-xs">
					<img
						src={photo}
						alt="{flavour} Mini Cookie Bites"
						loading="lazy"
						class="aspect-4/3 w-full object-cover transition-transform duration-500 group-hover:scale-105"
					/>
				</div>

				<div>
					<h3 class="font-serif text-2xl font-bold text-ink group-hover:text-burgundy">
						{flavour}
					</h3>
					<p class="mt-1 text-xs font-medium text-muted">50g · 100g · 250g · 500g</p>
				</div>
			</a>
		{/each}
	</div>
</section>

<!-- Featured Products -->
<section class="border-y border-border bg-cream/45 py-16">
	<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
		<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
			<div>
				<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">
					Curated Selection
				</p>
				<h2 class="mt-1.5 font-serif text-3xl font-bold text-ink sm:text-4xl">Featured Products</h2>
			</div>
			<a href="/shop" class="text-sm font-semibold text-burgundy hover:underline">
				Shop all products →
			</a>
		</div>

		<div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
			{#each data.featuredProducts as product (product.id)}
				<ProductCard {product} />
			{/each}
		</div>
	</div>
</section>

<!-- Bestsellers -->
<section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
	<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">Customer Favourites</p>
			<h2 class="mt-1.5 font-serif text-3xl font-bold text-ink sm:text-4xl">Bestsellers</h2>
		</div>
		<a href="/shop" class="text-sm font-semibold text-burgundy hover:underline">
			See all packs →
		</a>
	</div>

	<div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
		{#each data.bestsellers as product (product.id)}
			<ProductCard {product} />
		{/each}
	</div>
</section>

<!-- Gift Hampers & Dips -->
<section class="border-y border-gold/30 bg-burgundy py-16 text-offwhite">
	<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
		<div class="grid items-center gap-10 lg:grid-cols-12">
			<div class="lg:col-span-5">
				<div
					class="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-burgundy-dark/60 px-3.5 py-1 text-xs font-semibold tracking-wider uppercase text-gold-light"
				>
					<Gift class="h-3.5 w-3.5" />
					Gifting & Add-Ons
				</div>
				<h2 class="mt-4 font-serif text-4xl font-bold text-offwhite sm:text-5xl">
					Gift Boxes, Custom Hampers & Dips
				</h2>
				<p class="mt-4 text-sm leading-relaxed text-cream/85">
					Celebrate birthdays, festive occasions, and corporate events with custom Luckies gift
					hampers, celebration boxes, takeaway packs, and signature Chocolate & Nutella dips.
				</p>
				<div class="mt-7 flex flex-wrap gap-3">
					<a
						href="/gift-boxes"
						class="inline-flex items-center gap-2 rounded-full bg-gold px-6 py-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-gold-light"
					>
						Build a Custom Gift Box
						<ArrowRight class="h-4 w-4" />
					</a>
					<a
						href="{BRAND.whatsappUrl}?text={encodeURIComponent('Hi Luckies! I would like to customize a gift hamper.')}"
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex items-center gap-2 rounded-full border border-cream/30 px-6 py-3 text-sm font-semibold text-offwhite transition-colors hover:bg-burgundy-dark"
					>
						<MessageCircle class="h-4 w-4" />
						Customise on WhatsApp
					</a>
				</div>
			</div>

			<div class="grid gap-5 sm:grid-cols-2 lg:col-span-7">
				{#each data.hampersAndGifts as item (item.id)}
					<div class="group overflow-hidden rounded-2xl border border-gold/30 bg-burgundy-dark/75 transition-all hover:-translate-y-1 hover:border-gold">
						<div class="aspect-16/10 overflow-hidden bg-cream/20">
							<ProductVisual
								images={item.images}
								name={item.name}
								flavour={item.flavour}
								weight={item.weight}
								category={item.category}
								class="h-full w-full"
							/>
						</div>
						<div class="p-5">
							<span class="text-[11px] font-semibold tracking-wider uppercase text-gold-light">
								{item.category}
							</span>
							<h3 class="mt-1.5 font-serif text-2xl font-semibold text-offwhite">{item.name}</h3>
							<p class="mt-2 line-clamp-2 text-xs leading-relaxed text-cream/80">
								{item.description}
							</p>
							<div class="mt-4 flex items-center justify-between border-t border-cream/10 pt-3">
								<span class="text-lg font-bold text-gold-light">{formatINR(item.price)}</span>
								<a
									href="/product/{item.slug}"
									class="text-xs font-semibold text-offwhite underline decoration-gold underline-offset-4 hover:text-gold-light"
								>
									View Details →
								</a>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</div>
</section>

<!-- About Luckies -->
<section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
	<div class="gold-hairline grid items-center gap-10 rounded-3xl bg-cream/60 p-8 sm:p-12 lg:grid-cols-12">
		<div class="lg:col-span-7">
			<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">Our Story</p>
			<h2 class="mt-2 font-serif text-3xl font-bold text-ink sm:text-4xl">
				About {BRAND.name}
			</h2>
			<p class="mt-4 text-sm leading-relaxed text-muted sm:text-base">
				{BRAND.name} brings together bite-sized indulgence and thoughtful presentation. Whether you
				are picking up a 50g snack pack, pairing mini cookies with Chocolate or Nutella dips, or
				curating a bespoke gift hamper for someone special, every box is prepared with care.
			</p>
			<a
				href="/about"
				class="mt-6 inline-flex items-center gap-2 rounded-full bg-burgundy px-6 py-2.5 text-sm font-semibold text-offwhite transition-colors hover:bg-burgundy-dark"
			>
				Read more about us
				<ArrowRight class="h-4 w-4" />
			</a>
		</div>
		<div class="grid grid-cols-2 gap-4 lg:col-span-5">
			<div class="editorial-card rounded-2xl bg-offwhite p-5">
				<p class="font-serif text-2xl font-bold text-burgundy">5 Flavours</p>
				<p class="mt-1 text-xs text-muted">Pista, Badam, Chocolate, Red Velvet & Coffee</p>
			</div>
			<div class="editorial-card rounded-2xl bg-offwhite p-5">
				<p class="font-serif text-2xl font-bold text-burgundy">4 Pack Sizes</p>
				<p class="mt-1 text-xs text-muted">50g, 100g, 250g & 500g options</p>
			</div>
			<div class="editorial-card rounded-2xl bg-offwhite p-5">
				<p class="font-serif text-2xl font-bold text-burgundy">Dips & Packs</p>
				<p class="mt-1 text-xs text-muted">Chocolate dips, Nutella & takeaway packs</p>
			</div>
			<div class="editorial-card rounded-2xl bg-offwhite p-5">
				<p class="font-serif text-2xl font-bold text-burgundy">Gift Hampers</p>
				<p class="mt-1 text-xs text-muted">Gift boxes & custom hampers</p>
			</div>
		</div>
	</div>
</section>

<!-- Genuine Customer Testimonials (only displayed when real Firestore reviews exist) -->
{#if data.reviews.length > 0}
	<section class="border-t border-border bg-cream/35 py-16">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
			<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">
				Customer Reviews
			</p>
			<h2 class="mt-1.5 font-serif text-3xl font-bold text-ink sm:text-4xl">
				What Customers Say
			</h2>
			<div class="mt-8 grid gap-6 md:grid-cols-3">
				{#each data.reviews as review (review.id)}
					<div class="editorial-card rounded-2xl bg-white p-6">
						<div class="flex items-center gap-1 text-gold-dark">
							{#each Array(review.rating) as _}
								<Star class="h-4 w-4 fill-current" />
							{/each}
						</div>
						<p class="mt-3 text-sm leading-relaxed text-ink">“{review.comment}”</p>
						<p class="mt-4 text-xs font-semibold text-burgundy">— {review.customerName}</p>
					</div>
				{/each}
			</div>
		</div>
	</section>
{/if}

<!-- Instagram & WhatsApp CTA -->
<section class="border-t border-border bg-offwhite py-16">
	<div class="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
		<div class="editorial-card flex flex-col justify-between rounded-3xl bg-cream/65 p-8">
			<div>
				<div class="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-burgundy">
					<InstagramIcon class="h-4 w-4" />
					{BRAND.instagramHandle}
				</div>
				<h3 class="mt-3 font-serif text-3xl font-bold text-ink">Follow Us on Instagram</h3>
				<p class="mt-2 text-sm text-muted">
					See fresh batches, gift box unveilings, seasonal hampers, and flavour highlights on our
					official Instagram page.
				</p>
			</div>
			<div class="mt-6">
				<a
					href={BRAND.instagramUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="inline-flex items-center gap-2 rounded-full bg-burgundy px-6 py-3 text-sm font-semibold text-offwhite transition-colors hover:bg-burgundy-dark"
				>
					<InstagramIcon class="h-4 w-4" />
					Visit Instagram
				</a>
			</div>
		</div>

		<div class="flex flex-col justify-between rounded-3xl border border-gold/45 bg-burgundy p-8 text-offwhite shadow-(--shadow-card)">
			<div>
				<div class="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-gold-light">
					<MessageCircle class="h-4 w-4" />
					Direct Ordering & Custom Hampers
				</div>
				<h3 class="mt-3 font-serif text-3xl font-bold text-offwhite">Chat on Business WhatsApp</h3>
				<p class="mt-2 text-sm text-cream/85">
					Need help choosing flavours, bulk event packs, or custom gift hampers? Message us directly
					on {BRAND.whatsappDisplay}.
				</p>
			</div>
			<div class="mt-6">
				<a
					href={BRAND.whatsappUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="inline-flex items-center gap-2 rounded-full bg-gold px-6 py-3 text-sm font-semibold text-ink transition-colors hover:bg-gold-light"
				>
					<MessageCircle class="h-4 w-4" />
					Message {BRAND.whatsappDisplay}
				</a>
			</div>
		</div>
	</div>
</section>
