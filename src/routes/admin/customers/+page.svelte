<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import {
		AlertTriangle,
		Award,
		ChevronDown,
		ChevronUp,
		IndianRupee,
		Search,
		Trash2,
		Users,
		X
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import type { CustomerDirectoryEntry } from './+page.server';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatDate, formatINR, getOrderStatusBadgeClass } from '#lib/utils/format';

	let { data }: PageProps = $props();
	let search = $state('');
	let typeFilter = $state<'ALL' | 'REGISTERED' | 'GUEST'>('ALL');
	let expandedKey = $state<string | null>(null);

	let deleteTarget = $state<CustomerDirectoryEntry | null>(null);
	let alsoDeleteOrders = $state(true);
	let deleting = $state(false);

	let filteredCustomers = $derived(
		data.customers.filter((c) => {
			if (typeFilter === 'REGISTERED' && c.isGuest) return false;
			if (typeFilter === 'GUEST' && !c.isGuest) return false;
			const q = search.trim().toLowerCase();
			if (!q) return true;
			return `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q);
		})
	);

	let repeatBuyers = $derived(data.customers.filter((c) => c.orderCount > 1).length);
	let guestCount = $derived(data.customers.filter((c) => c.isGuest).length);
	let totalCustomerSpend = $derived(
		data.customers.reduce((sum, c) => sum + Number(c.totalSpent || 0), 0)
	);

	function openDeleteModal(cust: CustomerDirectoryEntry, e: MouseEvent) {
		e.stopPropagation();
		deleteTarget = cust;
		alsoDeleteOrders = true;
	}

	async function confirmDeleteCustomer() {
		if (!deleteTarget) return;
		deleting = true;
		try {
			const phoneKey = deleteTarget.isGuest
				? deleteTarget.key.replace(/^guest:/, '')
				: undefined;

			const res = await fetch('/api/admin/customers', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					isGuest: deleteTarget.isGuest,
					uid: deleteTarget.uid,
					phoneKey,
					deleteOrders: deleteTarget.isGuest ? true : alsoDeleteOrders
				})
			});
			const payload = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(payload.error || 'Could not delete customer records');

			toast.success(
				deleteTarget.isGuest
					? `Removed guest profile & ${payload.deletedOrders ?? 0} order(s) for ${deleteTarget.name}`
					: `Deleted ${deleteTarget.name}${payload.deletedOrders ? ` and ${payload.deletedOrders} order(s)` : ''}`
			);

			if (expandedKey === deleteTarget.key) expandedKey = null;
			deleteTarget = null;
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Delete failed');
		} finally {
			deleting = false;
		}
	}
</script>

<div>
	<h1 class="font-serif text-3xl font-bold text-ink">Customer & Guest Directory</h1>
	<p class="text-sm text-muted">
		View or remove registered accounts and guest WhatsApp customers along with full order histories.
	</p>
</div>

<div class="mt-6 grid gap-4 sm:grid-cols-3">
	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<div class="flex items-center justify-between text-xs font-semibold uppercase text-muted">
			<span>Total Customers</span>
			<Users class="h-4 w-4 text-burgundy" />
		</div>
		<p class="mt-2 font-serif text-3xl font-bold text-ink">{data.customers.length}</p>
		<p class="mt-1 text-xs text-muted">{guestCount} guest WhatsApp profiles</p>
	</div>
	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<div class="flex items-center justify-between text-xs font-semibold uppercase text-muted">
			<span>Repeat Customers</span>
			<Award class="h-4 w-4 text-gold-dark" />
		</div>
		<p class="mt-2 font-serif text-3xl font-bold text-ink">{repeatBuyers}</p>
	</div>
	<div class="rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
		<div class="flex items-center justify-between text-xs font-semibold uppercase text-muted">
			<span>Verified Paid Spend</span>
			<IndianRupee class="h-4 w-4 text-burgundy" />
		</div>
		<p class="mt-2 font-serif text-3xl font-bold text-burgundy">
			{formatINR(totalCustomerSpend)}
		</p>
	</div>
</div>

<div class="mt-6 rounded-2xl border border-border bg-white p-5 shadow-(--shadow-card)">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="relative w-full max-w-md">
			<Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
			<input
				type="search"
				bind:value={search}
				placeholder="Search customers by name, email, or phone..."
				class="w-full rounded-xl border border-border bg-offwhite py-2 pr-4 pl-10 text-sm"
			/>
		</div>

		<div class="flex gap-2 text-xs font-semibold">
			{#each [
				['ALL', 'All'],
				['REGISTERED', 'Registered'],
				['GUEST', 'Guest (WhatsApp)']
			] as [k, label]}
				<button
					type="button"
					onclick={() => (typeFilter = k as typeof typeFilter)}
					class="rounded-full px-3.5 py-1.5 {typeFilter === k
						? 'bg-burgundy text-offwhite'
						: 'border border-border bg-offwhite text-ink'}"
				>
					{label}
				</button>
			{/each}
		</div>
	</div>

	<div class="mt-4 space-y-3">
		{#if filteredCustomers.length === 0}
			<p class="py-10 text-center text-sm text-muted">No matching customers found.</p>
		{:else}
			{#each filteredCustomers as cust (cust.key)}
				{@const isOpen = expandedKey === cust.key}
				<div class="rounded-2xl border border-border bg-offwhite/50">
					<div class="flex w-full items-center justify-between gap-3 p-4">
						<button
							type="button"
							onclick={() => (expandedKey = isOpen ? null : cust.key)}
							class="flex flex-1 items-center justify-between gap-4 text-left"
						>
							<div>
								<div class="flex flex-wrap items-center gap-2">
									<p class="font-serif text-xl font-bold text-ink">{cust.name}</p>
									{#if cust.isGuest}
										<span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
											Guest (WhatsApp)
										</span>
									{:else if cust.role === 'admin'}
										<span class="rounded-full bg-gold/40 px-2 py-0.5 text-[10px] font-bold text-ink">
											ADMIN
										</span>
									{:else}
										<span class="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-burgundy">
											Registered
										</span>
									{/if}
								</div>
								<p class="text-xs text-muted">
									{cust.phone || 'No mobile'}{cust.email ? ` · ${cust.email}` : ''} ·
									{cust.addressCount} address{cust.addressCount === 1 ? '' : 'es'}
								</p>
							</div>
							<div class="flex items-center gap-4 text-right">
								<div>
									<p class="text-xs font-semibold text-burgundy">{cust.orderCount} Orders</p>
									<p class="text-xs text-muted">Paid: {formatINR(cust.totalSpent)}</p>
								</div>
								{#if isOpen}
									<ChevronUp class="h-4 w-4 text-muted" />
								{:else}
									<ChevronDown class="h-4 w-4 text-muted" />
								{/if}
							</div>
						</button>

						{#if cust.role !== 'admin'}
							<button
								type="button"
								onclick={(e) => openDeleteModal(cust, e)}
								title="Delete {cust.isGuest ? 'guest records' : 'customer'}"
								aria-label="Delete {cust.name}"
								class="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100"
							>
								<Trash2 class="h-3.5 w-3.5" />
								<span class="hidden sm:inline">Delete</span>
							</button>
						{/if}
					</div>

					{#if isOpen}
						<div class="border-t border-border bg-white px-5 py-4">
							{#if cust.orders.length === 0}
								<p class="text-xs text-muted">This customer has not placed any orders yet.</p>
							{:else}
								<ul class="space-y-2 text-xs">
									{#each cust.orders as ord}
										<li class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-offwhite p-3">
											<div>
												<span class="font-mono font-bold text-burgundy">{ord.orderId}</span>
												<span class="ml-2 text-muted">{formatDate(ord.createdAt)}</span>
											</div>
											<div class="flex items-center gap-3">
												<span class="font-bold">{formatINR(ord.total)}</span>
												<span class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {getOrderStatusBadgeClass(ord.orderStatus)}">
													{ord.orderStatus}
												</span>
											</div>
										</li>
									{/each}
								</ul>
							{/if}
						</div>
					{/if}
				</div>
			{/each}
		{/if}
	</div>
</div>

<!-- Delete Confirmation Modal -->
{#if deleteTarget}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs">
		<div class="w-full max-w-md rounded-3xl border border-border bg-white p-6 shadow-2xl">
			<div class="flex items-start justify-between gap-3">
				<div class="flex items-center gap-3">
					<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
						<AlertTriangle class="h-5 w-5" />
					</div>
					<div>
						<h2 class="font-serif text-2xl font-bold text-ink">
							Delete {deleteTarget.isGuest ? 'Guest Records' : 'Customer Account'}
						</h2>
						<p class="text-xs text-muted">{deleteTarget.name}</p>
					</div>
				</div>
				<button
					type="button"
					onclick={() => (deleteTarget = null)}
					class="rounded-full p-1 text-muted hover:bg-cream"
					aria-label="Close modal"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<div class="mt-4 space-y-3 text-xs leading-relaxed text-ink">
				{#if deleteTarget.isGuest}
					<p>
						This will permanently delete this guest WhatsApp profile and all
						<strong>{deleteTarget.orderCount}</strong> associated order(s) and invoice records from
						Firestore.
					</p>
				{:else}
					<p>
						This will permanently delete <strong>{deleteTarget.name}</strong> ({deleteTarget.email})'s
						Firebase Authentication login and profile document.
					</p>
					{#if deleteTarget.orderCount > 0}
						<label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-cream/40 p-3">
							<input
								type="checkbox"
								bind:checked={alsoDeleteOrders}
								class="mt-0.5 accent-burgundy"
							/>
							<span>
								Also permanently delete their <strong>{deleteTarget.orderCount}</strong> order(s) and
								invoice records (uncheck to keep anonymized order records).
							</span>
						</label>
					{/if}
				{/if}
			</div>

			<div class="mt-6 flex justify-end gap-3">
				<button
					type="button"
					disabled={deleting}
					onclick={() => (deleteTarget = null)}
					class="rounded-full border border-border px-4 py-2 text-xs font-semibold text-ink hover:bg-cream"
				>
					Cancel
				</button>
				<button
					type="button"
					disabled={deleting}
					onclick={confirmDeleteCustomer}
					class="inline-flex items-center gap-1.5 rounded-full bg-rose-700 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
				>
					<Trash2 class="h-3.5 w-3.5" />
					{deleting ? 'Deleting...' : 'Delete Permanently'}
				</button>
			</div>
		</div>
	</div>
{/if}
