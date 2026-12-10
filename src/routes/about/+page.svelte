<script lang="ts">
	import { BRAND, INITIAL_FLAVOURS, INITIAL_PACK_SIZES } from '#lib/config/brand';
	import { formatINR } from '#lib/utils/format';
	import { ArrowRight, MessageCircle } from '@lucide/svelte';
</script>

<svelte:head>
	<title>About Us | {BRAND.name}</title>
	<meta
		name="description"
		content="Learn about {BRAND.name} — {BRAND.tagline} Handcrafted mini cookies, chocolate dips, takeaway packs, and custom gift hampers."
	/>
</svelte:head>

<section class="bakery-band border-b border-border py-16">
	<div class="mx-auto max-w-4xl px-4 text-center sm:px-6">
		<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">Our Brand</p>
		<h1 class="mt-2 font-serif text-4xl font-bold text-ink sm:text-5xl">
			About {BRAND.name}
		</h1>
		<p class="mt-3 font-serif text-xl italic text-burgundy">{BRAND.tagline}</p>
	</div>
</section>

<section class="mx-auto max-w-4xl space-y-10 px-4 py-14 sm:px-6">
	<div class="space-y-4 text-base leading-relaxed text-muted">
		<p>
			<strong class="text-ink">{BRAND.name}</strong> specializes in bite-sized mini cookies,
			chocolate dips, takeaway packs, gift boxes, and custom gift hampers designed to make everyday
			snacking and celebrations effortless.
		</p>
		<p>
			We offer five core flavours — <strong class="text-ink">{INITIAL_FLAVOURS.join(', ')}</strong>
			— across convenient pack sizes starting at 50g, alongside Nutella and Chocolate dip cups and
			customisable hampers for birthdays, festive gifting, and events.
		</p>
	</div>

	<div class="grid gap-4 sm:grid-cols-4">
		{#each INITIAL_PACK_SIZES as pack}
			<a
				href="/shop?weight={encodeURIComponent(pack.weight)}"
				class="editorial-card rounded-2xl bg-white p-5 text-center"
			>
				<p class="text-xs font-semibold uppercase text-muted">{pack.weight}</p>
				<p class="mt-1 font-serif text-xl font-bold text-burgundy">From {formatINR(pack.price)}</p>
			</a>
		{/each}
	</div>

	<div class="flex flex-wrap gap-4 pt-2">
		<a
			href="/shop"
			class="inline-flex items-center gap-2 rounded-full bg-burgundy px-6 py-3 text-sm font-semibold text-offwhite hover:bg-burgundy-dark"
		>
			Browse Catalogue
			<ArrowRight class="h-4 w-4" />
		</a>
		<a
			href={BRAND.whatsappUrl}
			target="_blank"
			rel="noopener noreferrer"
			class="inline-flex items-center gap-2 rounded-full border border-burgundy/30 bg-white px-6 py-3 text-sm font-semibold text-burgundy hover:bg-cream"
		>
			<MessageCircle class="h-4 w-4" />
			Connect on WhatsApp
		</a>
	</div>
</section>

