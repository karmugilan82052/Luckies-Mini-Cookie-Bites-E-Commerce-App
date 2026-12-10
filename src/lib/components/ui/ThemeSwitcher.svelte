<script lang="ts">
	import { Palette } from '@lucide/svelte';
	import { STORE_THEMES, themeStore } from '#lib/stores/theme.svelte';
</script>

<div class="flex flex-wrap items-center gap-2">
	<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gold-light">
		<Palette class="h-3.5 w-3.5" />
		Theme:
	</span>
	{#each STORE_THEMES as t (t.id)}
		{@const active = themeStore.active === t.id}
		<button
			type="button"
			onclick={() => themeStore.select(t.id)}
			title={t.subtitle}
			class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all {active
				? 'border-gold bg-gold text-ink font-semibold'
				: 'border-cream/25 bg-burgundy-dark/50 text-cream/85 hover:border-gold/60'}"
		>
			<span
				class="h-2.5 w-2.5 rounded-full border border-white/50"
				style="background-color: {t.primaryHex};"
			></span>
			<span>{t.name.split(' ')[0]}</span>
		</button>
	{/each}
</div>

