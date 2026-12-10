<script lang="ts">
	import { Mail, MapPin, MessageCircle } from '@lucide/svelte';
	import InstagramIcon from '#lib/components/ui/InstagramIcon.svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Contact Us | {BRAND.name}</title>
</svelte:head>

<section class="bakery-band border-b border-border py-16">
	<div class="mx-auto max-w-4xl px-4 text-center sm:px-6">
		<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">Get in Touch</p>
		<h1 class="mt-2 font-serif text-4xl font-bold text-ink sm:text-5xl">Contact Us</h1>
		<p class="mt-3 text-sm text-muted">
			Questions about flavours, custom gift hampers, or an existing order? Reach us directly.
		</p>
	</div>
</section>

<section class="mx-auto max-w-5xl px-4 py-14 sm:px-6">
	<div class="grid gap-6 md:grid-cols-2">
		<a
			href={BRAND.whatsappUrl}
			target="_blank"
			rel="noopener noreferrer"
			class="editorial-card rounded-3xl bg-white p-8"
		>
			<MessageCircle class="h-7 w-7 text-burgundy" />
			<h2 class="mt-4 font-serif text-2xl font-bold text-ink">Business WhatsApp</h2>
			<p class="mt-2 text-sm text-muted">
				Chat directly for custom hampers, bulk orders, or order confirmation.
			</p>
			<p class="mt-4 text-base font-bold text-burgundy">{BRAND.whatsappDisplay}</p>
		</a>

		<a
			href={BRAND.instagramUrl}
			target="_blank"
			rel="noopener noreferrer"
			class="editorial-card rounded-3xl bg-white p-8"
		>
			<InstagramIcon class="h-7 w-7 text-burgundy" />
			<h2 class="mt-4 font-serif text-2xl font-bold text-ink">Instagram</h2>
			<p class="mt-2 text-sm text-muted">Follow our latest batches, gift boxes, and updates.</p>
			<p class="mt-4 text-base font-bold text-burgundy">{BRAND.instagramHandle}</p>
		</a>

		{#if data.settings.supportEmail}
			<div class="rounded-3xl border border-border bg-white p-8 shadow-(--shadow-card)">
				<Mail class="h-7 w-7 text-burgundy" />
				<h2 class="mt-4 font-serif text-2xl font-bold text-ink">Support Email</h2>
				<p class="mt-4 text-base font-bold text-burgundy">{data.settings.supportEmail}</p>
			</div>
		{/if}

		{#if data.settings.storeAddress}
			<div class="rounded-3xl border border-border bg-white p-8 shadow-(--shadow-card)">
				<MapPin class="h-7 w-7 text-burgundy" />
				<h2 class="mt-4 font-serif text-2xl font-bold text-ink">Bakery Location</h2>
				<p class="mt-3 text-sm leading-relaxed text-muted">{data.settings.storeAddress}</p>
			</div>
		{/if}
	</div>
</section>

