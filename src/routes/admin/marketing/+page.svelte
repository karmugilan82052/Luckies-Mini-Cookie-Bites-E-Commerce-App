<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { BellRing, MessageCircle, Plus, Trash2, Upload } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { STORE_THEMES, themeStore } from '#lib/stores/theme.svelte';
	import { uploadImageToStorage } from '#lib/services/storage-upload';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatDate, formatINR } from '#lib/utils/format';
	import type { Product, StoreTheme } from '#lib/types';

	let { data }: PageProps = $props();

	let couponCode = $state('');
	let discountType = $state<'PERCENT' | 'FLAT'>('PERCENT');
	let discountValue = $state(10);
	let minimumOrder = $state(199);
	let expiryDateStr = $state(
		new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10)
	);

	let bannerTitle = $state('');
	let bannerSubtitle = $state('');
	let bannerImageUrl = $state('');
	let uploadingBanner = $state(false);

	let shippingCharge = $state(0);
	let freeShippingThreshold = $state<string>('');
	let serviceableInfo = $state('');
	let supportEmail = $state('');
	let storeAddress = $state('');
	let legalEntityName = $state('');
	let fssaiNumber = $state('');
	let gstNumber = $state('');
	let announcementBar = $state('');
	let storeTheme = $state<StoreTheme>('burgundy');

	$effect(() => {
		shippingCharge = data.settings.shippingCharge;
		freeShippingThreshold =
			data.settings.freeShippingThreshold === null ? '' : String(data.settings.freeShippingThreshold);
		serviceableInfo = data.settings.serviceableInfo;
		supportEmail = data.settings.supportEmail;
		storeAddress = data.settings.storeAddress;
		legalEntityName = data.settings.legalEntityName;
		fssaiNumber = data.settings.fssaiNumber;
		gstNumber = data.settings.gstNumber ?? '';
		announcementBar = data.settings.announcementBar;
		storeTheme = data.settings.theme ?? 'burgundy';
	});

	let saving = $state(false);
	let testingAlert = $state(false);

	async function sendTestWhatsAppAlert() {
		testingAlert = true;
		try {
			const res = await fetch('/api/admin/notifications/test', { method: 'POST' });
			const payload = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(payload.error || 'Could not send test alert');
			toast.success(`Test WhatsApp alert sent via ${payload.channel} to +${payload.targetPhone}!`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Test alert failed');
		} finally {
			testingAlert = false;
		}
	}

	async function createCoupon(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		try {
			const expiryMs = new Date(`${expiryDateStr}T23:59:59`).getTime();
			const res = await fetch('/api/admin/coupons', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					code: couponCode.trim().toUpperCase(),
					discountType,
					discountValue: Number(discountValue),
					minimumOrder: Number(minimumOrder),
					expiryDate: expiryMs,
					active: true
				})
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Could not create coupon');
			couponCode = '';
			toast.success('Coupon created');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Coupon creation failed');
		} finally {
			saving = false;
		}
	}

	async function toggleCoupon(id: string, active: boolean) {
		try {
			const res = await fetch('/api/admin/coupons', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id, active: !active })
			});
			const payload = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(payload.error || 'Could not update coupon');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not update coupon');
		}
	}

	async function deleteCoupon(id: string) {
		try {
			const res = await fetch('/api/admin/coupons', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id })
			});
			const payload = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(payload.error || 'Could not delete coupon');
			toast.info('Coupon deleted');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not delete coupon');
		}
	}

	async function handleBannerUpload(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		uploadingBanner = true;
		try {
			bannerImageUrl = await uploadImageToStorage(file, 'banners');
			toast.success('Banner image uploaded');
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Upload failed');
		} finally {
			uploadingBanner = false;
		}
	}

	async function createBanner(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		try {
			const res = await fetch('/api/admin/marketing', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					kind: 'banner',
					data: {
						title: bannerTitle.trim(),
						subtitle: bannerSubtitle.trim(),
						imageUrl: bannerImageUrl.trim(),
						active: true,
						sortOrder: data.banners.length
					}
				})
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Could not add banner');
			bannerTitle = '';
			bannerSubtitle = '';
			bannerImageUrl = '';
			toast.success('Homepage banner added');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Failed to add banner');
		} finally {
			saving = false;
		}
	}

	async function deleteBanner(id: string) {
		try {
			const res = await fetch('/api/admin/marketing', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ kind: 'delete-banner', id })
			});
			const payload = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(payload.error || 'Could not delete banner');
			toast.info('Banner removed');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not delete banner');
		}
	}

	async function toggleMerchandising(product: Product, field: 'featured' | 'bestseller') {
		try {
			const res = await fetch(`/api/admin/products/${product.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ [field]: !product[field] })
			});
			if (!res.ok) throw new Error('Update failed');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Failed to update product');
		}
	}

	async function saveSettings(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		try {
			const res = await fetch('/api/admin/marketing', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					kind: 'settings',
					data: {
						shippingCharge: Number(shippingCharge),
						freeShippingThreshold:
							freeShippingThreshold.trim() === '' ? null : Number(freeShippingThreshold),
						serviceableInfo: serviceableInfo.trim(),
						supportEmail: supportEmail.trim(),
						storeAddress: storeAddress.trim(),
						legalEntityName: legalEntityName.trim(),
						fssaiNumber: fssaiNumber.trim(),
						gstNumber: gstNumber.trim(),
						announcementBar: announcementBar.trim(),
						theme: storeTheme
					}
				})
			});
			const payload = await res.json();
			if (!res.ok) throw new Error(payload.error || 'Failed to save settings');
			themeStore.select(storeTheme);
			toast.success('Store settings & theme saved');
			await invalidateAll();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Save failed');
		} finally {
			saving = false;
		}
	}
</script>

<div>
	<h1 class="font-serif text-3xl font-bold text-ink">Marketing & Storefront Config</h1>
	<p class="text-sm text-muted">
		Manage promotional coupons, homepage banners, featured/bestseller placements, and store policies.
	</p>
</div>

<div class="mt-6 grid gap-6 lg:grid-cols-2">
	<!-- Coupons -->
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
		<h2 class="font-serif text-2xl font-bold text-ink">Promotional Coupons</h2>
		<form onsubmit={createCoupon} class="mt-4 grid gap-3 sm:grid-cols-2">
			<input
				type="text"
				bind:value={couponCode}
				placeholder="Code (e.g. LUCKIES10)"
				required
				class="rounded-xl border border-border bg-offwhite px-3 py-2 text-xs uppercase"
			/>
			<select
				bind:value={discountType}
				class="rounded-xl border border-border bg-offwhite px-3 py-2 text-xs"
			>
				<option value="PERCENT">Percentage (%)</option>
				<option value="FLAT">Flat Discount (₹)</option>
			</select>
			<input
				type="number"
				min="1"
				bind:value={discountValue}
				placeholder="Discount value"
				required
				class="rounded-xl border border-border bg-offwhite px-3 py-2 text-xs"
			/>
			<input
				type="number"
				min="0"
				bind:value={minimumOrder}
				placeholder="Min order ₹"
				required
				class="rounded-xl border border-border bg-offwhite px-3 py-2 text-xs"
			/>
			<input
				type="date"
				bind:value={expiryDateStr}
				required
				class="rounded-xl border border-border bg-offwhite px-3 py-2 text-xs"
			/>
			<button
				type="submit"
				disabled={saving}
				class="inline-flex items-center justify-center gap-1.5 rounded-full bg-burgundy px-4 py-2 text-xs font-semibold text-offwhite"
			>
				<Plus class="h-3.5 w-3.5" />
				Create Coupon
			</button>
		</form>

		<ul class="mt-5 divide-y divide-border text-xs">
			{#each data.coupons as coupon (coupon.id)}
				{@const expired = coupon.expiryDate && Date.now() > coupon.expiryDate}
				<li class="flex items-center justify-between py-3">
					<div>
						<span class="font-mono font-bold text-burgundy">{coupon.code}</span>
						<span class="ml-2 text-muted">
							{coupon.discountType === 'PERCENT'
								? `${coupon.discountValue}% off`
								: `${formatINR(coupon.discountValue)} off`}
							(Min {formatINR(coupon.minimumOrder)})
						</span>
						<p class="text-xs {expired ? 'text-rose-700 font-semibold' : 'text-muted'}">
							{expired ? 'Expired: ' : 'Valid until: '}{formatDate(coupon.expiryDate)}
						</p>
					</div>
					<div class="flex items-center gap-2">
						<button
							type="button"
							onclick={() => toggleCoupon(coupon.id, coupon.active)}
							class="rounded-full px-2.5 py-0.5 font-semibold {coupon.active
								? 'bg-emerald-100 text-emerald-900'
								: 'bg-stone-200 text-stone-700'}"
						>
							{coupon.active ? 'Active' : 'Paused'}
						</button>
						<button
							type="button"
							onclick={() => deleteCoupon(coupon.id)}
							class="text-rose-700"
							aria-label="Delete coupon"
						>
							<Trash2 class="h-4 w-4" />
						</button>
					</div>
				</li>
			{/each}
		</ul>
	</div>

	<!-- Homepage Banners -->
	<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
		<h2 class="font-serif text-2xl font-bold text-ink">Homepage Hero Banners</h2>
		<form onsubmit={createBanner} class="mt-4 space-y-3">
			<input
				type="text"
				bind:value={bannerTitle}
				placeholder="Banner Title"
				required
				class="w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-xs"
			/>
			<input
				type="text"
				bind:value={bannerSubtitle}
				placeholder="Banner Subtitle (optional)"
				class="w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-xs"
			/>
			<div class="flex gap-2">
				<input
					type="text"
					bind:value={bannerImageUrl}
					placeholder="Banner Image URL (https://... or /images/...)"
					required
					class="flex-1 rounded-xl border border-border bg-offwhite px-3 py-2 text-xs"
				/>
				<label class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-cream px-3 py-2 text-xs font-semibold text-burgundy">
					<Upload class="h-3.5 w-3.5" />
					{uploadingBanner ? '...' : 'Upload'}
					<input type="file" accept="image/*" onchange={handleBannerUpload} class="hidden" />
				</label>
			</div>
			<button
				type="submit"
				disabled={saving || uploadingBanner}
				class="rounded-full bg-burgundy px-5 py-2 text-xs font-semibold text-offwhite"
			>
				Add Homepage Banner
			</button>
		</form>

		<ul class="mt-5 space-y-3">
			{#each data.banners as b (b.id)}
				<li class="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-xs">
					<div class="flex items-center gap-3">
						<img src={b.imageUrl} alt={b.title} class="h-12 w-12 rounded-lg object-cover" />
						<div>
							<p class="font-semibold text-ink">{b.title}</p>
							<p class="text-muted">{b.subtitle}</p>
						</div>
					</div>
					<button
						type="button"
						onclick={() => deleteBanner(b.id)}
						class="text-rose-700"
						aria-label="Delete banner"
					>
						<Trash2 class="h-4 w-4" />
					</button>
				</li>
			{/each}
		</ul>
	</div>
</div>

<!-- Homepage Merchandising Matrix -->
<div class="mt-6 rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
	<h2 class="font-serif text-2xl font-bold text-ink">Homepage Featured & Bestseller Placements</h2>
	<p class="mt-1 text-xs text-muted">
		Control which products appear in the Featured Products and Bestsellers sections on the Home page.
	</p>
	<div class="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
		{#each data.featuredProducts as prod (prod.id)}
			<div class="flex items-center justify-between gap-2 rounded-xl border border-border bg-offwhite/60 px-3.5 py-2.5 text-xs">
				<div class="min-w-0">
					<p class="truncate font-semibold text-ink">{prod.name}</p>
					<p class="text-xs text-muted">{prod.weight} · {formatINR(prod.price)}</p>
				</div>
				<div class="flex shrink-0 gap-1">
					<button
						type="button"
						onclick={() => toggleMerchandising(prod, 'featured')}
						class="rounded-full px-2 py-0.5 text-xs font-semibold {prod.featured
							? 'bg-gold/40 text-ink'
							: 'bg-white border border-border text-muted'}"
					>
						Featured
					</button>
					<button
						type="button"
						onclick={() => toggleMerchandising(prod, 'bestseller')}
						class="rounded-full px-2 py-0.5 text-xs font-semibold {prod.bestseller
							? 'bg-burgundy text-offwhite'
							: 'bg-white border border-border text-muted'}"
					>
						Best
					</button>
				</div>
			</div>
		{/each}
	</div>
</div>

<!-- Store Delivery & Business Settings -->
<div class="mt-6 rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
	<h2 class="font-serif text-2xl font-bold text-ink">Delivery, Contact & Business Settings</h2>
	<form onsubmit={saveSettings} class="mt-4 grid gap-4 sm:grid-cols-2">
		<div>
			<label for="s-ship" class="block text-xs font-semibold uppercase text-muted">
				Standard Delivery Charge (₹)
			</label>
			<input
				id="s-ship"
				type="number"
				min="0"
				bind:value={shippingCharge}
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			/>
		</div>
		<div>
			<label for="s-free" class="block text-xs font-semibold uppercase text-muted">
				Free Shipping Threshold (₹, blank if none)
			</label>
			<input
				id="s-free"
				type="number"
				min="0"
				bind:value={freeShippingThreshold}
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			/>
		</div>
		<div class="sm:col-span-2">
			<label for="s-ann" class="block text-xs font-semibold uppercase text-muted">
				Header Announcement Bar
			</label>
			<input
				id="s-ann"
				type="text"
				bind:value={announcementBar}
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			/>
		</div>
		<div>
			<label for="s-email" class="block text-xs font-semibold uppercase text-muted">
				Support Email
			</label>
			<input
				id="s-email"
				type="email"
				bind:value={supportEmail}
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			/>
		</div>
		<div>
			<label for="s-legal" class="block text-xs font-semibold uppercase text-muted">
				Legal Business Name
			</label>
			<input
				id="s-legal"
				type="text"
				bind:value={legalEntityName}
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			/>
		</div>
		<div>
			<label for="s-fssai" class="block text-xs font-semibold uppercase text-muted">
				FSSAI Registration (Optional)
			</label>
			<input
				id="s-fssai"
				type="text"
				bind:value={fssaiNumber}
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			/>
		</div>
		<div>
			<label for="s-gst" class="block text-xs font-semibold uppercase text-muted">
				Verified GSTIN (Optional — only shown on invoices if filled)
			</label>
			<input
				id="s-gst"
				type="text"
				bind:value={gstNumber}
				placeholder="Leave blank if GST is not applicable"
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm uppercase"
			/>
		</div>
		<div>
			<label for="s-service" class="block text-xs font-semibold uppercase text-muted">
				Delivery Policy Note
			</label>
			<input
				id="s-service"
				type="text"
				bind:value={serviceableInfo}
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			/>
		</div>
		<div class="sm:col-span-2">
			<label for="s-addr" class="block text-xs font-semibold uppercase text-muted">
				Store / Bakery Address
			</label>
			<input
				id="s-addr"
				type="text"
				bind:value={storeAddress}
				class="mt-1 w-full rounded-xl border border-border bg-offwhite px-3 py-2 text-sm"
			/>
		</div>
		<div class="sm:col-span-2">
			<p class="block text-xs font-semibold uppercase text-muted">Default Storefront Theme</p>
			<div class="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{#each STORE_THEMES as t (t.id)}
					{@const active = storeTheme === t.id}
					<button
						type="button"
						onclick={() => (storeTheme = t.id)}
						class="flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all {active
							? 'border-burgundy bg-cream/70 ring-1 ring-burgundy'
							: 'border-border bg-offwhite hover:border-burgundy/40'}"
					>
						<div class="mt-0.5 flex shrink-0 -space-x-1">
							<span class="h-5 w-5 rounded-full border border-white" style="background-color: {t.primaryHex};"></span>
							<span class="h-5 w-5 rounded-full border border-white" style="background-color: {t.goldHex};"></span>
						</div>
						<div>
							<p class="text-xs font-bold text-ink">{t.name}</p>
							<p class="mt-0.5 text-xs text-muted">{t.subtitle}</p>
						</div>
					</button>
				{/each}
			</div>
		</div>
		<div class="sm:col-span-2">
			<button
				type="submit"
				disabled={saving}
				class="rounded-full bg-burgundy px-6 py-2.5 text-xs font-semibold text-offwhite hover:bg-burgundy-dark"
			>
				Save Store Settings
			</button>
		</div>
	</form>
</div>

<!-- Automated Owner WhatsApp Notifications -->
<div class="mt-6 rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
	<div class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<div class="flex items-center gap-2">
				<BellRing class="h-5 w-5 text-burgundy" />
				<h2 class="font-serif text-2xl font-bold text-ink">
					Automated WhatsApp Order Notifications
				</h2>
			</div>
			<p class="mt-1 text-xs text-muted">
				Automatically receive a WhatsApp alert on <strong>+{data.notificationStatus.targetPhone}</strong>
				whenever a customer places an order on the website.
			</p>
		</div>

		<span
			class="rounded-full border px-3 py-1 text-xs font-semibold {data.notificationStatus.configured
				? 'border-emerald-200 bg-emerald-50 text-emerald-900'
				: 'border-amber-200 bg-amber-50 text-amber-900'}"
		>
			{data.notificationStatus.configured
				? `Active (${data.notificationStatus.channel})`
				: 'Setup Required in .env'}
		</span>
	</div>

	<div class="mt-4 rounded-xl border border-border bg-cream/45 p-4 text-xs leading-relaxed text-ink">
		<p class="font-semibold text-burgundy">Quick Free Setup (CallMeBot — 1 Minute):</p>
		<ol class="mt-1.5 list-inside list-decimal space-y-1 text-muted">
			<li>Save <strong>+34 644 71 98 99</strong> (CallMeBot) in your phone contacts on your business WhatsApp.</li>
			<li>Send the message <code class="rounded bg-white px-1.5 py-0.5 font-mono text-ink">I allow callmebot to send me messages</code> to that number on WhatsApp.</li>
			<li>Copy the API key you receive into <code class="rounded bg-white px-1.5 py-0.5 font-mono text-ink">.env</code> as <code class="rounded bg-white px-1.5 py-0.5 font-mono text-ink">CALLMEBOT_WHATSAPP_APIKEY=...</code> and restart the server.</li>
		</ol>
		<p class="mt-2 text-muted">
			For production high-volume messaging, configure Meta WhatsApp Cloud API (<code class="font-mono text-ink">WHATSAPP_CLOUD_ACCESS_TOKEN</code> + <code class="font-mono text-ink">WHATSAPP_CLOUD_PHONE_NUMBER_ID</code>) or <code class="font-mono text-ink">ORDER_NOTIFY_WEBHOOK_URL</code> in <code class="font-mono text-ink">.env</code>.
		</p>
	</div>

	<div class="mt-4">
		<button
			type="button"
			disabled={testingAlert || !data.notificationStatus.configured}
			onclick={sendTestWhatsAppAlert}
			class="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
		>
			<MessageCircle class="h-4 w-4" />
			{testingAlert ? 'Sending Test Alert...' : 'Send Test WhatsApp Alert'}
		</button>
	</div>
</div>
