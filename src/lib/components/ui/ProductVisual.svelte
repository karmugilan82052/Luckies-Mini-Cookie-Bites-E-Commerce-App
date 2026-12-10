<script lang="ts">
	import { getFlavourAccent } from '#lib/utils/format';

	interface Props {
		images?: string[];
		name: string;
		flavour: string;
		weight: string;
		category?: string;
		class?: string;
		priority?: boolean;
	}

	let {
		images = [],
		name,
		flavour,
		weight,
		category = 'Mini Cookies',
		class: className = '',
		priority = false
	}: Props = $props();

	let imageError = $state(false);

	function resolveStudioFallback(flav: string, cat: string): string {
		const f = flav.toLowerCase();
		const c = cat.toLowerCase();
		if (c.includes('gift') || c.includes('hamper') || c.includes('dip') || f.includes('nutella') || f.includes('assorted')) {
			return '/images/cookie-dips-hamper.jpg';
		}
		if (f.includes('pista')) return '/images/cookie-pista.jpg';
		if (f.includes('badam') || f.includes('almond')) return '/images/cookie-badam.jpg';
		if (f.includes('red velvet')) return '/images/cookie-red-velvet.jpg';
		if (f.includes('coffee')) return '/images/cookie-coffee.jpg';
		if (f.includes('chocolate')) return '/images/cookie-chocolate.jpg';
		return '/images/hero-cookies.jpg';
	}

	let primarySrc = $derived.by(() => {
		if (imageError) return '';
		if (images && images.length > 0 && images[0]) return images[0];
		return resolveStudioFallback(flavour, category);
	});
	let palette = $derived(getFlavourAccent(flavour));
</script>

<div
	class="relative overflow-hidden bg-cream/60 {className}"
	style={!primarySrc ? `background-color: ${palette.bg};` : undefined}
>
	{#if primarySrc}
		<img
			src={primarySrc}
			alt="{name} — {weight}"
			loading={priority ? 'eager' : 'lazy'}
			decoding="async"
			onerror={() => (imageError = true)}
			class="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
		/>
	{:else}
		<!-- Fallback bakery seal if image fails to load -->
		<div class="relative flex h-full w-full flex-col items-center justify-between p-4 text-center select-none sm:p-5">
			<div
				class="pointer-events-none absolute inset-2.5 rounded-xl border border-gold/40"
				aria-hidden="true"
			></div>
			<div class="relative z-10 flex w-full items-center justify-end px-1 text-[10px] font-bold tracking-[0.22em] uppercase text-burgundy/75">
				<span>✦ Luckies</span>
			</div>
			<div class="relative z-10 my-auto flex flex-col items-center gap-2.5">
				<div
					class="relative flex h-24 w-24 items-center justify-center rounded-full border-2 shadow-sm"
					style="border-color: {palette.accent}; background: radial-gradient(circle at 32% 30%, #ffffff 0%, {palette.bg} 78%);"
				>
					<svg viewBox="0 0 80 80" class="h-14 w-14" aria-hidden="true">
						<circle cx="40" cy="40" r="28" fill={palette.accent} opacity="0.14" />
						<circle cx="30" cy="34" r="7" fill={palette.accent} opacity="0.82" />
						<circle cx="48" cy="30" r="6" fill="var(--color-burgundy)" opacity="0.82" />
						<circle cx="44" cy="48" r="7.5" fill={palette.accent} opacity="0.92" />
						<circle cx="28" cy="48" r="4.5" fill="var(--color-gold)" opacity="0.9" />
					</svg>
				</div>
				<div>
					<p class="font-serif text-xl font-bold leading-tight text-burgundy sm:text-2xl">
						{flavour || category}
					</p>
					<p class="mt-0.5 text-[10px] font-semibold tracking-[0.18em] uppercase text-muted">
						{palette.label}
					</p>
				</div>
			</div>
			<div class="relative z-10 w-full border-t border-burgundy/15 pt-2 text-[10px] font-medium tracking-[0.2em] uppercase text-burgundy/70">
				Mini Cookie Bites
			</div>
		</div>
	{/if}
</div>
