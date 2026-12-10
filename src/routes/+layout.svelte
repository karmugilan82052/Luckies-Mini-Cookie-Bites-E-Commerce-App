<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import type { LayoutProps } from './$types';
	import { authStore } from '#lib/stores/auth.svelte';
	import { cart } from '#lib/stores/cart.svelte';
	import { themeStore } from '#lib/stores/theme.svelte';
	import Header from '#lib/components/layout/Header.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import CartDrawer from '#lib/components/layout/CartDrawer.svelte';
	import ToastContainer from '#lib/components/ui/ToastContainer.svelte';
	import { BRAND } from '#lib/config/brand';

	let { data, children }: LayoutProps = $props();

	$effect(() => {
		const user = data.user;
		const theme = data.settings.theme ?? 'burgundy';
		const products = data.activeProducts ?? [];
		untrack(() => {
			authStore.setUser(user);
			themeStore.init(theme);
			cart.syncWithCatalogue(products);
		});
	});

	$effect(() => {
		if (typeof document !== 'undefined') {
			if (themeStore.active === 'burgundy') {
				document.documentElement.removeAttribute('data-theme');
			} else {
				document.documentElement.setAttribute('data-theme', themeStore.active);
			}
		}
	});

	onMount(() => {
		if (!data.user) return;
		let unsub: (() => void) | undefined;
		import('#lib/services/auth-client').then(({ syncAuthListener }) => {
			unsub = syncAuthListener(() => data.user?.uid ?? null);
		});
		return () => unsub?.();
	});

	let isAdminRoute = $derived(page.url.pathname.startsWith('/admin'));
</script>

<svelte:head>
	<title>{BRAND.name} — {BRAND.tagline}</title>
	<meta
		name="description"
		content="{BRAND.name}: {BRAND.tagline} Handcrafted mini cookies, chocolate dips, takeaway packs, and custom gift hampers."
	/>
</svelte:head>

{#if isAdminRoute}
	{@render children()}
{:else}
	<div class="flex min-h-screen flex-col">
		<Header user={data.user} announcement={data.settings.announcementBar} />
		<main class="flex-1">
			{@render children()}
		</main>
		<Footer settings={data.settings} />
	</div>
	<CartDrawer settings={data.settings} dipUpsells={data.dipUpsells} />
{/if}

<ToastContainer />
