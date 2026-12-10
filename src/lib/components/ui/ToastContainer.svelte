<script lang="ts">
	import { toast } from '#lib/stores/toast.svelte';
	import { CheckCircle2, AlertCircle, Info, X } from '@lucide/svelte';
</script>

{#if toast.items.length > 0}
	<div
		aria-live="polite"
		class="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-2 sm:px-0"
	>
		{#each toast.items as item (item.id)}
			<div
				class="flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg backdrop-blur-sm transition-all
					{item.type === 'success'
					? 'border-emerald-200 bg-emerald-50/95 text-emerald-950'
					: item.type === 'error'
						? 'border-rose-200 bg-rose-50/95 text-rose-950'
						: 'border-border bg-offwhite/95 text-ink'}"
			>
				<div class="mt-0.5 shrink-0">
					{#if item.type === 'success'}
						<CheckCircle2 class="h-4 w-4 text-emerald-700" />
					{:else if item.type === 'error'}
						<AlertCircle class="h-4 w-4 text-rose-700" />
					{:else}
						<Info class="h-4 w-4 text-burgundy" />
					{/if}
				</div>
				<p class="flex-1 text-sm leading-snug font-medium">{item.message}</p>
				<button
					type="button"
					onclick={() => toast.dismiss(item.id)}
					class="rounded p-0.5 opacity-60 hover:opacity-100"
					aria-label="Dismiss notification"
				>
					<X class="h-4 w-4" />
				</button>
			</div>
		{/each}
	</div>
{/if}

