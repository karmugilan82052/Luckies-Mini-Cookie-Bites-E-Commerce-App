<script lang="ts">
	import { page } from '$app/state';
	import {
		BarChart3,
		Cookie,
		ExternalLink,
		FilePlus2,
		LayoutDashboard,
		LogOut,
		Megaphone,
		Menu,
		ShieldAlert,
		ShoppingBag,
		Users,
		X
	} from '@lucide/svelte';
	import type { LayoutProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { loginCustomer, logoutCustomer } from '#lib/services/auth-client';
	import { toast } from '#lib/stores/toast.svelte';

	let { data, children }: LayoutProps = $props();

	let email = $state('');
	let password = $state('');
	let busy = $state(false);
	let mobileSidebarOpen = $state(false);

	const navItems = [
		{ href: '/admin', label: 'Overview', icon: LayoutDashboard, badgeKey: null },
		{ href: '/admin/orders', label: 'Orders', icon: ShoppingBag, badgeKey: 'pendingOrders' as const },
		{ href: '/admin/orders/new', label: 'WhatsApp Billing', icon: FilePlus2, badgeKey: null },
		{ href: '/admin/products', label: 'Products & Stock', icon: Cookie, badgeKey: 'lowStock' as const },
		{ href: '/admin/customers', label: 'Customers', icon: Users, badgeKey: null },
		{ href: '/admin/marketing', label: 'Marketing & Settings', icon: Megaphone, badgeKey: null },
		{ href: '/admin/analytics', label: 'Analytics & Reports', icon: BarChart3, badgeKey: null }
	];

	let activeLabel = $derived(
		navItems.find((item) => item.href === page.url.pathname)?.label ?? 'Dashboard'
	);

	async function handleAdminSignIn(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		try {
			await loginCustomer(email.trim(), password);
			password = '';
			toast.success('Signed in to Admin');
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Sign-in failed');
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{activeLabel} | {BRAND.shortName} Admin</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if !data.authorized}
	<div class="flex min-h-screen items-center justify-center bg-cream/60 px-4">
		<div class="w-full max-w-md rounded-3xl border border-border bg-white p-8 shadow-(--shadow-elevated)">
			<div class="flex h-12 w-12 items-center justify-center rounded-full bg-burgundy text-gold-light">
				<ShieldAlert class="h-6 w-6" />
			</div>
			<h1 class="mt-4 font-serif text-3xl font-bold text-ink">Admin Access Required</h1>

			{#if data.user && !data.user.admin}
				<p class="mt-2 text-sm text-muted">
					Signed in as <strong>{data.user.email}</strong>, which does not have administrator
					privileges.
				</p>
				<div class="mt-6 flex gap-3">
					<a
						href="/"
						class="rounded-full bg-burgundy px-5 py-2.5 text-xs font-semibold text-offwhite"
					>
						Return to Store
					</a>
					<button
						type="button"
						onclick={() => logoutCustomer()}
						class="rounded-full border border-border px-5 py-2.5 text-xs font-semibold text-ink"
					>
						Sign Out
					</button>
				</div>
			{:else}
				<p class="mt-2 text-sm text-muted">
					Sign in with your administrator email to manage orders, inventory, and analytics.
				</p>
				<form onsubmit={handleAdminSignIn} class="mt-6 space-y-4">
					<div>
						<label for="adm-email" class="block text-xs font-semibold uppercase text-muted">
							Admin Email
						</label>
						<input
							id="adm-email"
							type="email"
							bind:value={email}
							required
							class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
						/>
					</div>
					<div>
						<label for="adm-pass" class="block text-xs font-semibold uppercase text-muted">
							Password
						</label>
						<input
							id="adm-pass"
							type="password"
							bind:value={password}
							required
							class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
						/>
					</div>
					<button
						type="submit"
						disabled={busy}
						class="w-full rounded-full bg-burgundy py-3 text-sm font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
					>
						{busy ? 'Verifying...' : 'Sign In to Admin'}
					</button>
				</form>
				<div class="mt-4 text-center">
					<a href="/" class="text-xs font-semibold text-burgundy hover:underline">
						← Back to Storefront
					</a>
				</div>
			{/if}
		</div>
	</div>
{:else}
	<div class="admin-shell flex min-h-screen bg-[#F6F2EC]">
		<!-- Desktop Sidebar -->
		<aside class="hidden w-68 shrink-0 flex-col border-r border-gold/20 bg-burgundy text-cream lg:flex">
			<div class="flex items-center gap-3 border-b border-cream/15 px-6 py-5">
				<img
					src="/images/shop-logo.jpg"
					alt="{BRAND.name} logo"
					class="h-11 w-11 rounded-xl border border-gold/60 bg-white object-cover shadow-xs"
				/>
				<div class="min-w-0">
					<p class="truncate font-serif text-xl font-bold text-offwhite">{BRAND.shortName}</p>
					<p class="truncate text-xs font-semibold tracking-[0.18em] uppercase text-gold-light">
						Store Operations
					</p>
				</div>
			</div>

			<nav class="flex-1 space-y-1 p-4">
				{#each navItems as item}
					{@const active = page.url.pathname === item.href}
					{@const Icon = item.icon}
					{@const badgeCount = item.badgeKey ? data.badges[item.badgeKey] : 0}
					<a
						href={item.href}
						class="flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all {active
							? 'bg-gold text-ink shadow-xs'
							: 'text-cream/85 hover:bg-burgundy-dark hover:text-offwhite'}"
					>
						<span class="flex items-center gap-3">
							<Icon class="h-4 w-4" />
							{item.label}
						</span>
						{#if badgeCount > 0}
							<span
								class="rounded-full px-2 py-0.5 text-xs font-bold {active
									? 'bg-burgundy text-offwhite'
									: item.badgeKey === 'lowStock'
										? 'bg-rose-500/90 text-white'
										: 'bg-gold/90 text-ink'}"
							>
								{badgeCount}
							</span>
						{/if}
					</a>
				{/each}
			</nav>

			<div class="border-t border-cream/15 p-4 text-xs">
				<div class="mb-3 rounded-xl bg-burgundy-dark/70 px-3.5 py-2.5">
					<p class="text-xs uppercase tracking-wider text-gold-light">Signed in as</p>
					<p class="mt-0.5 truncate font-medium text-offwhite">{data.user?.email}</p>
				</div>
				<a
					href="/"
					class="flex items-center justify-between rounded-xl px-3 py-2 font-semibold text-cream/90 hover:bg-burgundy-dark"
				>
					<span>View Storefront</span>
					<ExternalLink class="h-3.5 w-3.5" />
				</a>
				<button
					type="button"
					onclick={() => logoutCustomer()}
					class="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 font-semibold text-cream/80 hover:bg-burgundy-dark hover:text-offwhite"
				>
					<LogOut class="h-3.5 w-3.5" />
					Sign Out
				</button>
			</div>
		</aside>

		<!-- Mobile Slide-Over Sidebar -->
		{#if mobileSidebarOpen}
			<div class="fixed inset-0 z-50 flex lg:hidden">
				<button
					type="button"
					class="fixed inset-0 bg-ink/50"
					onclick={() => (mobileSidebarOpen = false)}
					aria-label="Close admin menu"
				></button>
				<aside class="relative z-10 flex w-72 flex-col bg-burgundy text-cream">
					<div class="flex items-center justify-between border-b border-cream/15 px-5 py-4">
						<span class="font-serif text-xl font-bold text-offwhite">{BRAND.shortName} Admin</span>
						<button type="button" onclick={() => (mobileSidebarOpen = false)} class="p-1">
							<X class="h-5 w-5" />
						</button>
					</div>
					<nav class="flex-1 space-y-1 p-3">
						{#each navItems as item}
							{@const active = page.url.pathname === item.href}
							{@const Icon = item.icon}
							<a
								href={item.href}
								onclick={() => (mobileSidebarOpen = false)}
								class="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold {active
									? 'bg-gold text-ink'
									: 'text-cream/85 hover:bg-burgundy-dark'}"
							>
								<Icon class="h-4 w-4" />
								{item.label}
							</a>
						{/each}
					</nav>
					<div class="border-t border-cream/15 p-3">
						<a href="/" class="block rounded-xl px-3 py-2 text-xs font-semibold text-cream">
							View Storefront ↗
						</a>
						<button
							type="button"
							onclick={() => logoutCustomer()}
							class="mt-1 w-full rounded-xl px-3 py-2 text-left text-xs font-semibold text-cream/85"
						>
							Sign Out
						</button>
					</div>
				</aside>
			</div>
		{/if}

		<!-- Main Workspace -->
		<div class="flex min-w-0 flex-1 flex-col">
			<header class="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur-md sm:px-8">
				<div class="flex items-center gap-3">
					<button
						type="button"
						onclick={() => (mobileSidebarOpen = true)}
						class="rounded-lg p-2 text-ink hover:bg-cream lg:hidden"
						aria-label="Open menu"
					>
						<Menu class="h-5 w-5" />
					</button>
					<div>
						<p class="text-xs font-semibold tracking-[0.18em] uppercase text-gold-dark">
							{BRAND.name}
						</p>
						<p class="font-serif text-xl font-bold text-ink leading-tight">{activeLabel}</p>
					</div>
				</div>

				<div class="flex items-center gap-2.5">
					{#if data.badges.newOrders > 0}
						<a
							href="/admin/orders"
							class="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 sm:inline-flex"
						>
							<span class="h-2 w-2 rounded-full bg-amber-500"></span>
							{data.badges.newOrders} New Order{data.badges.newOrders > 1 ? 's' : ''}
						</a>
					{/if}
					<a
						href="/admin/orders/new"
						class="rounded-full bg-burgundy px-4 py-1.5 text-xs font-semibold text-offwhite hover:bg-burgundy-dark"
					>
						+ WhatsApp Order
					</a>
					<a
						href="/"
						class="hidden rounded-full border border-border bg-offwhite px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-cream sm:inline-flex items-center gap-1"
					>
						Storefront
						<ExternalLink class="h-3 w-3" />
					</a>
				</div>
			</header>

			<main class="flex-1 p-4 sm:p-8">
				<div class="mx-auto max-w-7xl">
					{@render children()}
				</div>
			</main>
		</div>
	</div>
{/if}
