<script lang="ts">
	import { page } from '$app/state';
	import { ArrowLeft, Cookie } from '@lucide/svelte';
</script>

<section class="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-24 text-center">
	<div class="flex h-16 w-16 items-center justify-center rounded-full bg-cream text-burgundy">
		<Cookie class="h-8 w-8" />
	</div>
	<p class="mt-6 text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">
		Error {page.status}
	</p>
	<h1 class="mt-2 font-serif text-4xl font-bold text-ink sm:text-5xl">
		{page.status === 404 ? 'Page Not Found' : 'Something Went Wrong'}
	</h1>
	<p class="mt-4 text-sm leading-relaxed text-muted">
		{page.error?.message ||
			'We could not locate the page you were looking for. Return to our shop to continue browsing.'}
	</p>
	<div class="mt-8 flex flex-wrap justify-center gap-3">
		<a
			href="/"
			class="inline-flex items-center gap-2 rounded-full bg-burgundy px-6 py-3 text-sm font-semibold text-offwhite hover:bg-burgundy-dark"
		>
			<ArrowLeft class="h-4 w-4" />
			Back to Home
		</a>
		<a
			href="/shop"
			class="inline-flex items-center rounded-full border border-burgundy/30 bg-white px-6 py-3 text-sm font-semibold text-burgundy hover:bg-cream"
		>
			Explore Shop
		</a>
	</div>
</section>

