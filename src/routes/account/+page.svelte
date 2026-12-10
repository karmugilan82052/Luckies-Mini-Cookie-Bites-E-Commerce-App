<script lang="ts">
	import { page } from '$app/state';
	import { goto, invalidateAll } from '$app/navigation';
	import {
		LogOut,
		MapPin,
		Package,
		Plus,
		Trash2,
		User as UserIcon,
		ShieldCheck
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { loginCustomer, logoutCustomer, registerCustomer } from '#lib/services/auth-client';
	import { toast } from '#lib/stores/toast.svelte';
	import {
		formatDate,
		formatINR,
		getOrderStatusBadgeClass,
		getPaymentStatusBadgeClass
	} from '#lib/utils/format';
	import type { Address } from '#lib/types';

	let { data }: PageProps = $props();

	let authMode = $state<'login' | 'register'>('login');
	let busy = $state(false);

	// Login / Register fields
	let email = $state('');
	let password = $state('');
	let regName = $state('');
	let regPhone = $state('');

	// Profile fields
	let profileName = $state('');
	let profilePhone = $state('');
	let addresses = $state<Address[]>([]);

	$effect(() => {
		profileName = data.profile?.name || data.user?.name || '';
		profilePhone = data.profile?.phone || '';
		addresses = data.profile?.addresses ?? [];
	});

	// New address form
	let showAddressForm = $state(false);
	let addrLabel = $state('Home');
	let addrRecipient = $state('');
	let addrPhone = $state('');
	let addrLine1 = $state('');
	let addrLine2 = $state('');
	let addrCity = $state('');
	let addrState = $state('');
	let addrPincode = $state('');

	async function handleAuth(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		try {
			let signedInUser = null;
			if (authMode === 'login') {
				signedInUser = await loginCustomer(email.trim(), password);
				toast.success(signedInUser?.admin ? 'Welcome back, Admin!' : 'Welcome back!');
			} else {
				signedInUser = await registerCustomer({
					name: regName.trim(),
					email: email.trim(),
					phone: regPhone.trim(),
					password
				});
				toast.success('Account created successfully!');
			}
			password = '';
			const nextPath = page.url.searchParams.get('next');
			if (nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')) {
				await goto(nextPath);
			} else if (signedInUser?.admin) {
				await goto('/admin');
			}
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Authentication failed');
		} finally {
			busy = false;
		}
	}

	async function handleLogout() {
		busy = true;
		try {
			await logoutCustomer();
			toast.info('Signed out');
		} finally {
			busy = false;
		}
	}

	async function saveProfile(nextAddresses?: Address[]) {
		busy = true;
		try {
			const res = await fetch('/api/account/profile', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: profileName.trim(),
					phone: profilePhone.trim(),
					addresses: nextAddresses ?? addresses
				})
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Could not update profile');
			toast.success('Profile updated');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Failed to save profile');
		} finally {
			busy = false;
		}
	}

	async function addAddress(e: SubmitEvent) {
		e.preventDefault();
		const newAddr: Address = {
			id: crypto.randomUUID?.() ?? `${Date.now()}`,
			label: addrLabel.trim() || 'Home',
			recipientName: addrRecipient.trim(),
			phone: addrPhone.trim(),
			line1: addrLine1.trim(),
			line2: addrLine2.trim(),
			city: addrCity.trim(),
			state: addrState.trim(),
			pincode: addrPincode.trim(),
			isDefault: addresses.length === 0
		};
		const next = [...addresses, newAddr];
		await saveProfile(next);
		showAddressForm = false;
		addrRecipient = '';
		addrPhone = '';
		addrLine1 = '';
		addrLine2 = '';
		addrCity = '';
		addrState = '';
		addrPincode = '';
	}

	async function removeAddress(id: string) {
		const next = addresses.filter((a) => a.id !== id);
		await saveProfile(next);
	}
</script>

<svelte:head>
	<title>My Account | {BRAND.name}</title>
</svelte:head>

<section class="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
	{#if !data.user}
		<div class="mx-auto max-w-md rounded-3xl border border-border bg-white p-8 shadow-(--shadow-card)">
			<div class="text-center">
				<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">
					Customer Portal
				</p>
				<h1 class="mt-2 font-serif text-3xl font-bold text-ink">
					{authMode === 'login' ? 'Sign In' : 'Create Account'}
				</h1>
				<p class="mt-1.5 text-sm text-muted">
					Track orders, manage saved delivery addresses, and checkout faster.
				</p>
			</div>

			{#if page.url.searchParams.get('next') === '/checkout'}
				<div class="mt-4 rounded-2xl border border-gold/50 bg-cream/70 px-4 py-3 text-xs font-medium text-burgundy">
					Please sign in or register to complete your purchase. Your cart items are saved and you
					will be redirected straight to checkout.
				</div>
			{/if}

			<div class="mt-6 grid grid-cols-2 rounded-full border border-border bg-cream/60 p-1">
				<button
					type="button"
					onclick={() => (authMode = 'login')}
					class="rounded-full py-2 text-xs font-semibold transition-colors {authMode === 'login'
						? 'bg-burgundy text-offwhite'
						: 'text-ink'}"
				>
					Sign In
				</button>
				<button
					type="button"
					onclick={() => (authMode = 'register')}
					class="rounded-full py-2 text-xs font-semibold transition-colors {authMode === 'register'
						? 'bg-burgundy text-offwhite'
						: 'text-ink'}"
				>
					Register
				</button>
			</div>

			<form onsubmit={handleAuth} class="mt-6 space-y-4">
				{#if authMode === 'register'}
					<div>
						<label for="reg-name" class="block text-xs font-semibold uppercase text-muted">
							Full Name
						</label>
						<input
							id="reg-name"
							type="text"
							bind:value={regName}
							required
							minlength="2"
							class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
						/>
					</div>
					<div>
						<label for="reg-phone" class="block text-xs font-semibold uppercase text-muted">
							Mobile Number
						</label>
						<input
							id="reg-phone"
							type="tel"
							bind:value={regPhone}
							required
							placeholder="10-digit mobile number"
							class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
						/>
					</div>
				{/if}

				<div>
					<label for="auth-email" class="block text-xs font-semibold uppercase text-muted">
						Email Address
					</label>
					<input
						id="auth-email"
						type="email"
						bind:value={email}
						required
						class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
					/>
				</div>

				<div>
					<label for="auth-password" class="block text-xs font-semibold uppercase text-muted">
						Password
					</label>
					<input
						id="auth-password"
						type="password"
						bind:value={password}
						required
						minlength={authMode === 'register' ? 8 : 6}
						autocomplete={authMode === 'register' ? 'new-password' : 'current-password'}
						class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
					/>
					{#if authMode === 'register'}
						<p class="mt-1 text-xs text-muted">
							Use at least 8 characters with both letters and numbers.
						</p>
					{/if}
				</div>

				<button
					type="submit"
					disabled={busy}
					class="w-full rounded-full bg-burgundy py-3 text-sm font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
				>
					{busy ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
				</button>
			</form>
		</div>
	{:else}
		<!-- Authenticated Account Dashboard -->
		<div class="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
			<div>
				<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">My Account</p>
				<h1 class="mt-1 font-serif text-3xl font-bold text-ink sm:text-4xl">
					Hello, {profileName || data.user.email}
				</h1>
				<p class="text-sm text-muted">{data.user.email}</p>
			</div>

			<div class="flex items-center gap-3">
				{#if data.user.admin}
					<a
						href="/admin"
						class="inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-xs font-semibold text-ink hover:bg-gold-light"
					>
						<ShieldCheck class="h-4 w-4" />
						Open Admin Dashboard
					</a>
				{/if}
				<button
					type="button"
					onclick={handleLogout}
					disabled={busy}
					class="inline-flex items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-cream"
				>
					<LogOut class="h-4 w-4" />
					Sign Out
				</button>
			</div>
		</div>

		<div class="mt-8 grid gap-8 lg:grid-cols-12">
			<!-- Left Column: Profile & Saved Addresses -->
			<div class="space-y-6 lg:col-span-5">
				<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
					<div class="flex items-center gap-2">
						<UserIcon class="h-5 w-5 text-burgundy" />
						<h2 class="font-serif text-2xl font-bold text-ink">Profile Details</h2>
					</div>

					<form
						onsubmit={(e) => {
							e.preventDefault();
							saveProfile();
						}}
						class="mt-4 space-y-4"
					>
						<div>
							<label for="prof-name" class="block text-xs font-semibold uppercase text-muted">
								Full Name
							</label>
							<input
								id="prof-name"
								type="text"
								bind:value={profileName}
								required
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
						<div>
							<label for="prof-phone" class="block text-xs font-semibold uppercase text-muted">
								Mobile Number
							</label>
							<input
								id="prof-phone"
								type="tel"
								bind:value={profilePhone}
								placeholder="10-digit mobile number"
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
						<button
							type="submit"
							disabled={busy}
							class="rounded-full bg-burgundy px-5 py-2 text-xs font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
						>
							Save Profile
						</button>
					</form>
				</div>

				<!-- Saved Delivery Addresses -->
				<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
					<div class="flex items-center justify-between">
						<div class="flex items-center gap-2">
							<MapPin class="h-5 w-5 text-burgundy" />
							<h2 class="font-serif text-2xl font-bold text-ink">Saved Addresses</h2>
						</div>
						<button
							type="button"
							onclick={() => (showAddressForm = !showAddressForm)}
							class="inline-flex items-center gap-1 text-xs font-semibold text-burgundy hover:underline"
						>
							<Plus class="h-3.5 w-3.5" />
							Add New
						</button>
					</div>

					{#if showAddressForm}
						<form onsubmit={addAddress} class="mt-4 space-y-3 rounded-xl bg-cream/50 p-4">
							<div class="grid grid-cols-2 gap-3">
								<input
									type="text"
									bind:value={addrLabel}
									placeholder="Label (Home/Work)"
									required
									class="rounded-lg border border-border bg-white px-3 py-2 text-xs"
								/>
								<input
									type="text"
									bind:value={addrRecipient}
									placeholder="Recipient Name"
									required
									class="rounded-lg border border-border bg-white px-3 py-2 text-xs"
								/>
							</div>
							<input
								type="tel"
								bind:value={addrPhone}
								placeholder="Mobile Number"
								required
								class="w-full rounded-lg border border-border bg-white px-3 py-2 text-xs"
							/>
							<input
								type="text"
								bind:value={addrLine1}
								placeholder="Address Line 1"
								required
								class="w-full rounded-lg border border-border bg-white px-3 py-2 text-xs"
							/>
							<input
								type="text"
								bind:value={addrLine2}
								placeholder="Landmark / Apartment (optional)"
								class="w-full rounded-lg border border-border bg-white px-3 py-2 text-xs"
							/>
							<div class="grid grid-cols-3 gap-2">
								<input
									type="text"
									bind:value={addrCity}
									placeholder="City"
									required
									class="rounded-lg border border-border bg-white px-3 py-2 text-xs"
								/>
								<input
									type="text"
									bind:value={addrState}
									placeholder="State"
									required
									class="rounded-lg border border-border bg-white px-3 py-2 text-xs"
								/>
								<input
									type="text"
									bind:value={addrPincode}
									placeholder="PIN Code"
									required
									class="rounded-lg border border-border bg-white px-3 py-2 text-xs"
								/>
							</div>
							<div class="flex gap-2">
								<button
									type="submit"
									disabled={busy}
									class="rounded-full bg-burgundy px-4 py-1.5 text-xs font-semibold text-offwhite"
								>
									Save Address
								</button>
								<button
									type="button"
									onclick={() => (showAddressForm = false)}
									class="rounded-full border border-border bg-white px-4 py-1.5 text-xs"
								>
									Cancel
								</button>
							</div>
						</form>
					{/if}

					{#if addresses.length === 0}
						<p class="mt-4 text-sm text-muted">No saved delivery addresses yet.</p>
					{:else}
						<ul class="mt-4 space-y-3">
							{#each addresses as addr (addr.id)}
								<li class="flex items-start justify-between gap-3 rounded-xl border border-border p-3.5">
									<div class="text-xs leading-relaxed">
										<span class="rounded bg-cream px-2 py-0.5 font-semibold text-burgundy">
											{addr.label}
										</span>
										<p class="mt-1 font-semibold text-ink">
											{addr.recipientName} · {addr.phone}
										</p>
										<p class="text-muted">
											{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} - {addr.pincode}
										</p>
									</div>
									<button
										type="button"
										onclick={() => removeAddress(addr.id)}
										class="text-muted hover:text-rose-700"
										aria-label="Delete address"
									>
										<Trash2 class="h-4 w-4" />
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			</div>

			<!-- Right Column: Order History & Tracking -->
			<div class="lg:col-span-7">
				<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
					<div class="flex items-center gap-2">
						<Package class="h-5 w-5 text-burgundy" />
						<h2 class="font-serif text-2xl font-bold text-ink">Order History & Tracking</h2>
					</div>

					{#if data.orders.length === 0}
						<div class="mt-8 rounded-2xl bg-cream/40 p-8 text-center">
							<p class="font-serif text-xl font-semibold text-ink">No orders placed yet</p>
							<p class="mt-1 text-sm text-muted">
								Once you place an order via Razorpay or WhatsApp, it will appear here with live
								status tracking.
							</p>
							<a
								href="/shop"
								class="mt-5 inline-block rounded-full bg-burgundy px-6 py-2.5 text-xs font-semibold text-offwhite"
							>
								Start Shopping
							</a>
						</div>
					{:else}
						<div class="mt-5 space-y-4">
							{#each data.orders as order (order.orderId)}
								<div class="rounded-2xl border border-border p-4 transition-colors hover:border-burgundy/40">
									<div class="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
										<div>
											<p class="font-mono text-xs font-bold text-burgundy">{order.orderId}</p>
											<p class="text-xs text-muted">{formatDate(order.createdAt)}</p>
										</div>
										<div class="flex flex-wrap items-center gap-2">
											<span
												class="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold {getOrderStatusBadgeClass(order.orderStatus)}"
											>
												{order.orderStatus}
											</span>
											<span
												class="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold {getPaymentStatusBadgeClass(order.paymentStatus)}"
											>
												{order.paymentMethod}: {order.paymentStatus}
											</span>
										</div>
									</div>

									<ul class="mt-3 space-y-1 text-xs text-ink">
										{#each order.items as item}
											<li class="flex justify-between">
												<span>
													{item.quantity} × {item.name} ({item.weight})
												</span>
												<span class="font-medium">{formatINR(item.lineTotal)}</span>
											</li>
										{/each}
									</ul>

									<div class="mt-3 flex items-center justify-between border-t border-border/70 pt-3">
										<span class="text-sm font-bold text-burgundy">
											Total: {formatINR(order.total)}
										</span>
										<a
											href="/order/{order.orderId}"
											class="text-xs font-semibold text-burgundy hover:underline"
										>
											Track Order →
										</a>
									</div>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			</div>
		</div>
	{/if}
</section>

