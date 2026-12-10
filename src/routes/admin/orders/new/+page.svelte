<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import {
		ArrowLeft,
		CheckCircle2,
		Database,
		Download,
		FileText,
		MessageCircle,
		Minus,
		Plus,
		Search,
		Trash2
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatDate, formatINR } from '#lib/utils/format';
	import type { Order, OrderStatus, PaymentMethod, PaymentStatus, Product, UserProfile } from '#lib/types';

	let { data }: PageProps = $props();

	// Customer details (login NOT required for WhatsApp guest orders)
	let linkedCustomerId = $state<string | null>(null);
	let custName = $state('');
	let custPhone = $state('');
	let custEmail = $state('');
	let deliveryType = $state<'DELIVERY' | 'PICKUP'>('DELIVERY');
	let address = $state('');
	let city = $state('');
	let stateName = $state('');
	let pincode = $state('');
	let notes = $state('');

	// Catalogue & selected line items
	let search = $state('');
	let flavourFilter = $state('ALL');
	let lineItems = $state<Array<{ product: Product; quantity: number }>>([]);

	// Billing & Payment controls
	let discount = $state(0);
	let shippingCharge = $state(0);
	let paymentMethod = $state<Exclude<PaymentMethod, 'RAZORPAY'>>('WHATSAPP');
	let paymentStatus = $state<Extract<PaymentStatus, 'PENDING' | 'PAID' | 'PARTIALLY_PAID' | 'REFUNDED'>>('PENDING');
	let amountPaid = $state(0);
	let orderStatus = $state<Extract<OrderStatus, 'NEW' | 'CONFIRMED' | 'PREPARING' | 'DISPATCHED' | 'DELIVERED'>>('CONFIRMED');

	let creating = $state(false);
	let seeding = $state(false);
	let createdResult = $state<{
		order: Order;
		invoiceNumber: string;
		storageUploaded: boolean;
		invoiceDownloadUrl: string;
		whatsappInvoiceUrl: string;
	} | null>(null);

	$effect(() => {
		shippingCharge = deliveryType === 'PICKUP' ? 0 : data.settings.shippingCharge;
	});

	let flavours = $derived([
		'ALL',
		...Array.from(new Set(data.products.map((p) => p.flavour).filter(Boolean)))
	]);

	let filteredCatalogue = $derived(
		data.products.filter((p) => {
			if (flavourFilter !== 'ALL' && p.flavour !== flavourFilter) return false;
			const q = search.trim().toLowerCase();
			if (!q) return true;
			return `${p.name} ${p.flavour} ${p.weight} ${p.category}`.toLowerCase().includes(q);
		})
	);

	let subtotal = $derived(
		lineItems.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0)
	);
	let safeDiscount = $derived(Math.min(subtotal, Math.max(0, Number(discount || 0))));
	let safeShipping = $derived(Math.max(0, Number(shippingCharge || 0)));
	let grandTotal = $derived(Math.max(0, subtotal - safeDiscount + safeShipping));

	function addProductToBill(product: Product) {
		if (product.stock <= 0) {
			toast.error(`${product.name} (${product.weight}) is out of stock.`);
			return;
		}
		const existing = lineItems.find((i) => i.product.id === product.id);
		if (existing) {
			if (existing.quantity >= product.stock) {
				toast.error(`Only ${product.stock} units available in stock.`);
				return;
			}
			lineItems = lineItems.map((i) =>
				i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
			);
		} else {
			lineItems = [...lineItems, { product, quantity: 1 }];
		}
	}

	function updateQty(productId: string, qty: number) {
		if (qty <= 0) {
			lineItems = lineItems.filter((i) => i.product.id !== productId);
			return;
		}
		lineItems = lineItems.map((i) =>
			i.product.id === productId
				? { ...i, quantity: Math.min(qty, i.product.stock) }
				: i
		);
	}

	function selectRegisteredCustomer(e: Event) {
		const uid = (e.currentTarget as HTMLSelectElement).value;
		if (!uid) {
			linkedCustomerId = null;
			return;
		}
		const cust = data.customers.find((c: UserProfile) => c.uid === uid);
		if (!cust) return;
		linkedCustomerId = cust.uid;
		custName = cust.name;
		custPhone = cust.phone;
		custEmail = cust.email;
		const defAddr = cust.addresses?.[0];
		if (defAddr) {
			address = defAddr.line2 ? `${defAddr.line1}, ${defAddr.line2}` : defAddr.line1;
			city = defAddr.city;
			stateName = defAddr.state;
			pincode = defAddr.pincode;
		}
	}

	async function submitManualOrder(e: SubmitEvent) {
		e.preventDefault();
		if (lineItems.length === 0) {
			toast.error('Please add at least one product from the catalogue.');
			return;
		}

		creating = true;
		try {
			const res = await fetch('/api/admin/orders/manual', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					customerId: linkedCustomerId,
					customerDetails: {
						name: custName.trim(),
						phone: custPhone.trim(),
						email: custEmail.trim(),
						deliveryType,
						address: deliveryType === 'PICKUP' ? 'Store Pickup' : address.trim(),
						city: deliveryType === 'PICKUP' ? '' : city.trim(),
						state: deliveryType === 'PICKUP' ? '' : stateName.trim(),
						pincode: deliveryType === 'PICKUP' ? '' : pincode.trim(),
						notes: notes.trim()
					},
					items: lineItems.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
					discount: safeDiscount,
					shippingCharge: safeShipping,
					paymentMethod,
					paymentStatus,
					amountPaid: paymentStatus === 'PARTIALLY_PAID' ? Number(amountPaid || 0) : undefined,
					orderStatus
				})
			});

			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Could not create order');

			createdResult = payload;
			toast.success(`Order ${payload.order.orderId} & Invoice ${payload.invoiceNumber} created!`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Order creation failed');
		} finally {
			creating = false;
		}
	}

	function startAnother() {
		createdResult = null;
		linkedCustomerId = null;
		custName = '';
		custPhone = '';
		custEmail = '';
		address = '';
		city = '';
		stateName = '';
		pincode = '';
		notes = '';
		lineItems = [];
		discount = 0;
		amountPaid = 0;
	}

	async function seedCatalogueFromBilling() {
		seeding = true;
		try {
			const res = await fetch('/api/admin/seed', { method: 'POST' });
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Failed to seed catalogue');
			toast.success(`Seeded ${payload.inserted} initial products to Firestore.`);
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Seed failed');
		} finally {
			seeding = false;
		}
	}
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<div>
		<a
			href="/admin/orders"
			class="inline-flex items-center gap-1 text-xs font-semibold text-burgundy hover:underline"
		>
			<ArrowLeft class="h-3.5 w-3.5" />
			Back to Orders
		</a>
		<h1 class="mt-1 font-serif text-3xl font-bold text-ink">
			WhatsApp Manual Order & Billing
		</h1>
		<p class="text-sm text-muted">
			Create guest or registered customer orders from live Firestore prices and generate PDF invoices.
		</p>
	</div>
</div>

{#if data.products.length === 0 && !createdResult}
	<div class="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold/50 bg-cream p-5">
		<div>
			<p class="font-serif text-xl font-bold text-burgundy">Firestore Catalogue Is Empty</p>
			<p class="text-xs text-muted">
				Initialize your products in Firestore first so live prices and stock can be billed.
			</p>
		</div>
		<button
			type="button"
			disabled={seeding}
			onclick={seedCatalogueFromBilling}
			class="inline-flex items-center gap-2 rounded-full bg-burgundy px-5 py-2.5 text-xs font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-50"
		>
			<Database class="h-4 w-4" />
			{seeding ? 'Seeding...' : 'Initialize Catalogue in Firestore'}
		</button>
	</div>
{/if}

{#if createdResult}
	<div class="mt-6 rounded-3xl border border-emerald-200 bg-white p-8 shadow-(--shadow-elevated)">
		<div class="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
			<div class="flex items-start gap-3">
				<div class="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
					<CheckCircle2 class="h-6 w-6" />
				</div>
				<div>
					<p class="text-xs font-semibold uppercase tracking-wider text-emerald-800">
						Order & Invoice Ready
					</p>
					<h2 class="font-serif text-2xl font-bold text-ink">
						Order {createdResult.order.orderId}
					</h2>
					<p class="text-xs text-muted">
						Invoice No: <strong class="text-burgundy">{createdResult.invoiceNumber}</strong> ·
						Grand Total: <strong class="text-ink">{formatINR(createdResult.order.total)}</strong>
						{createdResult.storageUploaded ? ' · PDF archived in Firebase Storage' : ''}
					</p>
				</div>
			</div>

			<button
				type="button"
				onclick={startAnother}
				class="rounded-full border border-border px-4 py-2 text-xs font-semibold text-ink hover:bg-cream"
			>
				+ Create Another Order
			</button>
		</div>

		<div class="mt-6 flex flex-wrap gap-3">
			<a
				href={createdResult.whatsappInvoiceUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-6 py-3 text-xs font-semibold text-white hover:bg-emerald-800"
			>
				<MessageCircle class="h-4 w-4" />
				Send Invoice via WhatsApp
			</a>

			<a
				href={createdResult.invoiceDownloadUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="inline-flex items-center gap-2 rounded-full bg-burgundy px-6 py-3 text-xs font-semibold text-offwhite hover:bg-burgundy-dark"
			>
				<FileText class="h-4 w-4" />
				View PDF Invoice
			</a>

			<a
				href="{createdResult.invoiceDownloadUrl}&download=1"
				class="inline-flex items-center gap-2 rounded-full border border-burgundy/30 bg-cream px-6 py-3 text-xs font-semibold text-burgundy hover:bg-gold/25"
			>
				<Download class="h-4 w-4" />
				Download PDF
			</a>
		</div>

		<p class="mt-4 text-xs text-muted">
			Note: Sending via WhatsApp opens your WhatsApp chat with the pre-filled summary and PDF
			download link; delivery & payment statuses remain as configured until you confirm them.
		</p>

		<!-- Full Branded On-Screen Invoice Sheet Preview -->
		<div class="mt-6 overflow-hidden rounded-2xl border-2 border-gold/45 bg-offwhite shadow-sm">
			<div class="flex flex-wrap items-center justify-between gap-4 border-b-2 border-gold bg-burgundy px-6 py-5 text-offwhite">
				<div class="flex items-center gap-3.5">
					<img
						src="/images/shop-logo.jpg"
						alt="{BRAND.name} logo"
						class="h-14 w-14 rounded-xl border-2 border-gold bg-white object-cover"
					/>
					<div>
						<p class="font-serif text-2xl font-bold text-offwhite">
							{data.settings.legalEntityName || BRAND.name}
						</p>
						<p class="text-xs italic text-gold-light">{BRAND.tagline}</p>
						<p class="mt-0.5 text-xs text-cream/85">
							WhatsApp: {BRAND.whatsappDisplay} · IG: {BRAND.instagramHandle}
						</p>
					</div>
				</div>
				<div class="text-right">
					<p class="font-serif text-2xl font-bold tracking-wider text-gold-light">INVOICE</p>
					<p class="font-mono text-xs font-semibold text-offwhite">{createdResult.invoiceNumber}</p>
					<p class="text-xs text-cream/80">{formatDate(createdResult.order.createdAt)}</p>
				</div>
			</div>

			<div class="grid gap-4 border-b border-border bg-white p-6 text-xs sm:grid-cols-2">
				<div class="rounded-xl border border-border bg-offwhite p-4">
					<p class="font-bold uppercase tracking-wider text-burgundy">Billed From</p>
					<p class="mt-1.5 font-semibold text-ink">{data.settings.legalEntityName || BRAND.name}</p>
					{#if data.settings.storeAddress}
						<p class="text-muted">{data.settings.storeAddress}</p>
					{/if}
					{#if data.settings.supportEmail}
						<p class="text-muted">Email: {data.settings.supportEmail}</p>
					{/if}
					<p class="text-muted">WhatsApp: {BRAND.whatsappDisplay}</p>
					{#if data.settings.gstNumber}
						<p class="text-muted">GSTIN: {data.settings.gstNumber}</p>
					{/if}
				</div>
				<div class="rounded-xl border border-border bg-offwhite p-4">
					<p class="font-bold uppercase tracking-wider text-burgundy">Billed / Delivered To</p>
					<p class="mt-1.5 font-semibold text-ink">{createdResult.order.customerDetails.name}</p>
					<p class="text-muted">Mobile: {createdResult.order.customerDetails.phone}</p>
					{#if createdResult.order.customerDetails.email}
						<p class="text-muted">Email: {createdResult.order.customerDetails.email}</p>
					{/if}
					{#if createdResult.order.customerDetails.deliveryType === 'PICKUP'}
						<p class="font-medium text-burgundy">Store Pickup</p>
					{:else}
						<p class="text-muted">
							{createdResult.order.customerDetails.address}, {createdResult.order.customerDetails.city},
							{createdResult.order.customerDetails.state} - {createdResult.order.customerDetails.pincode}
						</p>
					{/if}
				</div>
			</div>

			<div class="bg-white px-6 py-4">
				<table class="w-full text-left text-xs">
					<thead class="bg-burgundy text-offwhite">
						<tr>
							<th class="px-3 py-2">#</th>
							<th class="px-3 py-2">Product</th>
							<th class="px-3 py-2">Pack</th>
							<th class="px-3 py-2">Qty</th>
							<th class="px-3 py-2 text-right">Rate</th>
							<th class="px-3 py-2 text-right">Amount</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-border">
						{#each createdResult.order.items as item, idx}
							<tr>
								<td class="px-3 py-2.5 text-muted">{idx + 1}</td>
								<td class="px-3 py-2.5 font-semibold text-ink">{item.name}</td>
								<td class="px-3 py-2.5 text-muted">{item.weight}</td>
								<td class="px-3 py-2.5 font-semibold">{item.quantity}</td>
								<td class="px-3 py-2.5 text-right">{formatINR(item.unitPrice)}</td>
								<td class="px-3 py-2.5 text-right font-bold text-ink">{formatINR(item.lineTotal)}</td>
							</tr>
						{/each}
					</tbody>
				</table>

				<div class="mt-4 flex flex-wrap justify-between gap-4 border-t border-border pt-4 text-xs">
					<div class="text-muted">
						<p>
							Payment: <strong class="text-ink">{createdResult.order.paymentMethod}</strong> ({createdResult.order.paymentStatus})
						</p>
						<p>Status: <strong class="text-burgundy">{createdResult.order.orderStatus}</strong></p>
					</div>
					<div class="w-full max-w-xs space-y-1">
						<div class="flex justify-between text-muted">
							<span>Subtotal</span>
							<span class="font-semibold text-ink">{formatINR(createdResult.order.subtotal)}</span>
						</div>
						{#if createdResult.order.discount > 0}
							<div class="flex justify-between text-emerald-800">
								<span>Discount</span>
								<span class="font-semibold">-{formatINR(createdResult.order.discount)}</span>
							</div>
						{/if}
						<div class="flex justify-between text-muted">
							<span>Delivery</span>
							<span class="font-semibold text-ink">{formatINR(createdResult.order.shippingCharge)}</span>
						</div>
						<div class="flex justify-between rounded-lg bg-burgundy px-3 py-2 text-sm font-bold text-offwhite">
							<span class="text-gold-light">Grand Total</span>
							<span>{formatINR(createdResult.order.total)}</span>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
{:else}
	<form onsubmit={submitManualOrder} class="mt-6 grid gap-6 lg:grid-cols-12">
		<!-- Left: Customer Details + Firestore Catalogue Picker -->
		<div class="space-y-6 lg:col-span-7">
			<!-- Customer Details -->
			<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 class="font-serif text-2xl font-bold text-ink">1. Customer Details</h2>
						<p class="text-xs text-muted">No customer login required for WhatsApp guest orders.</p>
					</div>

					{#if data.customers.length > 0}
						<select
							onchange={selectRegisteredCustomer}
							aria-label="Optional link registered customer"
							class="rounded-xl border border-border bg-offwhite px-3 py-1.5 text-xs"
						>
							<option value="">Guest Customer (No Account)</option>
							{#each data.customers as c}
								<option value={c.uid}>{c.name} ({c.email})</option>
							{/each}
						</select>
					{/if}
				</div>

				<div class="mt-4 grid gap-4 sm:grid-cols-2">
					<div>
						<label for="m-name" class="block text-xs font-semibold uppercase text-muted">
							Customer Name *
						</label>
						<input
							id="m-name"
							type="text"
							bind:value={custName}
							required
							minlength="2"
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					<div>
						<label for="m-phone" class="block text-xs font-semibold uppercase text-muted">
							WhatsApp Number *
						</label>
						<input
							id="m-phone"
							type="tel"
							bind:value={custPhone}
							required
							placeholder="10-digit WhatsApp mobile"
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					<div>
						<label for="m-email" class="block text-xs font-semibold uppercase text-muted">
							Email (Optional)
						</label>
						<input
							id="m-email"
							type="email"
							bind:value={custEmail}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
					<div>
						<label for="m-fulfil" class="block text-xs font-semibold uppercase text-muted">
							Fulfilment
						</label>
						<select
							id="m-fulfil"
							bind:value={deliveryType}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						>
							<option value="DELIVERY">Home Delivery</option>
							<option value="PICKUP">Store Pickup</option>
						</select>
					</div>

					{#if deliveryType === 'DELIVERY'}
						<div class="sm:col-span-2">
							<label for="m-addr" class="block text-xs font-semibold uppercase text-muted">
								Delivery Address *
							</label>
							<textarea
								id="m-addr"
								bind:value={address}
								rows="2"
								required
								class="mt-1 w-full rounded-xl border border-border bg-offwhite p-3 text-sm"
							></textarea>
						</div>
						<div>
							<label for="m-city" class="block text-xs font-semibold uppercase text-muted">
								City
							</label>
							<input
								id="m-city"
								type="text"
								bind:value={city}
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
						<div>
							<label for="m-state" class="block text-xs font-semibold uppercase text-muted">
								State
							</label>
							<input
								id="m-state"
								type="text"
								bind:value={stateName}
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
						<div>
							<label for="m-pin" class="block text-xs font-semibold uppercase text-muted">
								PIN Code *
							</label>
							<input
								id="m-pin"
								type="text"
								bind:value={pincode}
								required
								pattern="[1-9][0-9]{5}"
								placeholder="6-digit PIN"
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
							/>
						</div>
					{/if}

					<div class={deliveryType === 'PICKUP' ? 'sm:col-span-2' : ''}>
						<label for="m-notes" class="block text-xs font-semibold uppercase text-muted">
							Order / Gift Notes
						</label>
						<input
							id="m-notes"
							type="text"
							bind:value={notes}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
						/>
					</div>
				</div>
			</div>

			<!-- Catalogue Picker -->
			<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
				<h2 class="font-serif text-2xl font-bold text-ink">2. Select Products from Firestore</h2>
				<div class="mt-3 flex flex-wrap gap-3">
					<div class="relative flex-1">
						<Search class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
						<input
							type="search"
							bind:value={search}
							placeholder="Search flavour, pack size, or gift box..."
							class="w-full rounded-xl border border-border bg-offwhite py-2 pr-3 pl-9 text-sm"
						/>
					</div>
					<select
						bind:value={flavourFilter}
						class="rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
					>
						{#each flavours as flav}
							<option value={flav}>{flav === 'ALL' ? 'All Flavours' : flav}</option>
						{/each}
					</select>
				</div>

				<div class="mt-4 grid max-h-96 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
					{#each filteredCatalogue as prod (prod.id)}
						<button
							type="button"
							disabled={prod.stock <= 0}
							onclick={() => addProductToBill(prod)}
							class="flex items-center justify-between gap-2 rounded-xl border border-border bg-offwhite/70 p-3 text-left transition-colors hover:border-burgundy disabled:opacity-45"
						>
							<div class="min-w-0">
								<p class="truncate text-xs font-bold text-ink">{prod.name}</p>
								<p class="text-[11px] text-muted">
									{prod.flavour} · {prod.weight} · Stock: {prod.stock}
								</p>
							</div>
							<span class="shrink-0 rounded-full bg-cream px-2.5 py-1 text-xs font-bold text-burgundy">
								{formatINR(prod.price)} +
							</span>
						</button>
					{/each}
				</div>
			</div>
		</div>

		<!-- Right: Live Bill & Payment -->
		<div class="lg:col-span-5">
			<div class="sticky top-20 rounded-2xl border border-border bg-white p-6 shadow-(--shadow-elevated)">
				<h2 class="font-serif text-2xl font-bold text-ink">3. Order Bill & Payment</h2>

				{#if lineItems.length === 0}
					<p class="my-6 rounded-xl bg-cream/45 p-5 text-center text-xs text-muted">
						Click products on the left to add them to this bill.
					</p>
				{:else}
					<ul class="mt-4 divide-y divide-border text-xs">
						{#each lineItems as item (item.product.id)}
							<li class="flex items-center justify-between gap-2 py-2.5">
								<div class="min-w-0 flex-1">
									<p class="truncate font-semibold text-ink">{item.product.name}</p>
									<p class="text-[11px] text-muted">
										{item.product.weight} · {formatINR(item.product.price)}
									</p>
								</div>
								<div class="inline-flex items-center rounded-full border border-border bg-offwhite">
									<button
										type="button"
										onclick={() => updateQty(item.product.id, item.quantity - 1)}
										class="p-1"
										aria-label="Decrease"
									>
										<Minus class="h-3 w-3" />
									</button>
									<span class="min-w-6 text-center font-bold">{item.quantity}</span>
									<button
										type="button"
										onclick={() => updateQty(item.product.id, item.quantity + 1)}
										class="p-1"
										aria-label="Increase"
									>
										<Plus class="h-3 w-3" />
									</button>
								</div>
								<span class="min-w-16 text-right font-bold text-burgundy">
									{formatINR(item.product.price * item.quantity)}
								</span>
								<button
									type="button"
									onclick={() => updateQty(item.product.id, 0)}
									class="text-rose-700"
									aria-label="Remove item"
								>
									<Trash2 class="h-3.5 w-3.5" />
								</button>
							</li>
						{/each}
					</ul>
				{/if}

				<div class="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
					<div>
						<label for="b-disc" class="block text-xs font-semibold uppercase text-muted">
							Admin Discount (₹)
						</label>
						<input
							id="b-disc"
							type="number"
							min="0"
							max={subtotal}
							bind:value={discount}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-1.5 text-sm"
						/>
					</div>
					<div>
						<label for="b-ship" class="block text-xs font-semibold uppercase text-muted">
							Delivery Charge (₹)
						</label>
						<input
							id="b-ship"
							type="number"
							min="0"
							bind:value={shippingCharge}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-1.5 text-sm"
						/>
					</div>
					<div>
						<label for="b-pmethod" class="block text-xs font-semibold uppercase text-muted">
							Payment Method
						</label>
						<select
							id="b-pmethod"
							bind:value={paymentMethod}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-1.5 text-sm"
						>
							<option value="WHATSAPP">WhatsApp</option>
							<option value="UPI">UPI</option>
							<option value="CASH">Cash</option>
							<option value="BANK_TRANSFER">Bank Transfer</option>
							<option value="OTHER">Other</option>
						</select>
					</div>
					<div>
						<label for="b-pstat" class="block text-xs font-semibold uppercase text-muted">
							Payment Status
						</label>
						<select
							id="b-pstat"
							bind:value={paymentStatus}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-1.5 text-sm"
						>
							<option value="PENDING">PENDING</option>
							<option value="PAID">PAID</option>
							<option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
							<option value="REFUNDED">REFUNDED</option>
						</select>
					</div>
					{#if paymentStatus === 'PARTIALLY_PAID'}
						<div class="col-span-2">
							<label for="b-paid" class="block text-xs font-semibold uppercase text-muted">
								Amount Paid So Far (₹)
							</label>
							<input
								id="b-paid"
								type="number"
								min="0"
								max={grandTotal}
								bind:value={amountPaid}
								class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-1.5 text-sm"
							/>
						</div>
					{/if}
					<div class="col-span-2">
						<label for="b-ostat" class="block text-xs font-semibold uppercase text-muted">
							Initial Order Status
						</label>
						<select
							id="b-ostat"
							bind:value={orderStatus}
							class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-1.5 text-sm"
						>
							<option value="NEW">NEW</option>
							<option value="CONFIRMED">CONFIRMED</option>
							<option value="PREPARING">PREPARING</option>
							<option value="DISPATCHED">DISPATCHED</option>
							<option value="DELIVERED">DELIVERED</option>
						</select>
					</div>
				</div>

				<dl class="mt-4 space-y-1.5 border-t border-border pt-4 text-sm">
					<div class="flex justify-between text-muted">
						<dt>Subtotal</dt>
						<dd>{formatINR(subtotal)}</dd>
					</div>
					{#if safeDiscount > 0}
						<div class="flex justify-between text-emerald-800">
							<dt>Discount</dt>
							<dd>-{formatINR(safeDiscount)}</dd>
						</div>
					{/if}
					<div class="flex justify-between text-muted">
						<dt>Delivery</dt>
						<dd>{formatINR(safeShipping)}</dd>
					</div>
					<div class="flex justify-between pt-2 text-lg font-bold text-burgundy">
						<dt>Final Payable</dt>
						<dd>{formatINR(grandTotal)}</dd>
					</div>
				</dl>

				<button
					type="submit"
					disabled={creating || lineItems.length === 0}
					class="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-burgundy py-3.5 text-sm font-semibold text-offwhite hover:bg-burgundy-dark disabled:opacity-45"
				>
					<FileText class="h-4 w-4" />
					{creating ? 'Creating Order & PDF...' : 'Create Order & Generate Invoice'}
				</button>
			</div>
		</div>
	</form>
{/if}
