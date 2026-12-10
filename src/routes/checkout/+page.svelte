<script lang="ts">
	import { goto } from '$app/navigation';
	import { CreditCard, Lock, MessageCircle, ShieldCheck, ShoppingBag, Store, Truck } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';
	import { cart } from '#lib/stores/cart.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { formatINR } from '#lib/utils/format';
	import type { Address } from '#lib/types';

	let { data }: PageProps = $props();

	let name = $state('');
	let phone = $state('');
	let email = $state('');

	let deliveryType = $state<'DELIVERY' | 'PICKUP'>('DELIVERY');
	let address = $state('');
	let city = $state('');
	let stateName = $state('');
	let pincode = $state('');
	let notes = $state('');

	$effect(() => {
		if (!name) name = data.profile?.name || data.user?.name || '';
		if (!phone) phone = data.profile?.phone || '';
		if (!email) email = data.profile?.email || data.user?.email || '';
		if (!notes && cart.giftNote) notes = cart.giftNote;
	});

	let paymentMethod = $state<'RAZORPAY' | 'WHATSAPP'>('WHATSAPP');
	let paymentInitDone = $state(false);
	let submitting = $state(false);
	let errorMessage = $state('');

	$effect(() => {
		if (!paymentInitDone) {
			paymentMethod = data.razorpayEnabled ? 'RAZORPAY' : 'WHATSAPP';
			paymentInitDone = true;
		} else if (!data.razorpayEnabled && paymentMethod === 'RAZORPAY') {
			paymentMethod = 'WHATSAPP';
		}
	});

	let discountedSubtotal = $derived(Math.max(0, cart.subtotal - cart.discountAmount));
	let shippingCharge = $derived.by(() => {
		if (cart.items.length === 0 || deliveryType === 'PICKUP') return 0;
		const threshold = data.settings.freeShippingThreshold;
		if (threshold !== null && threshold > 0 && discountedSubtotal >= threshold) return 0;
		return Math.max(0, data.settings.shippingCharge || 0);
	});
	let finalTotal = $derived(discountedSubtotal + shippingCharge);

	function applySavedAddress(addr: Address) {
		name = addr.recipientName;
		phone = addr.phone;
		address = addr.line2 ? `${addr.line1}, ${addr.line2}` : addr.line1;
		city = addr.city;
		stateName = addr.state;
		pincode = addr.pincode;
	}

	function loadRazorpayScript(): Promise<boolean> {
		return new Promise((resolve) => {
			if (typeof window === 'undefined') return resolve(false);
			if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve(true);

			const script = document.createElement('script');
			script.src = 'https://checkout.razorpay.com/v1/checkout.js';
			script.async = true;
			script.onload = () => resolve(true);
			script.onerror = () => resolve(false);
			document.body.appendChild(script);
		});
	}

	async function handleCheckout(e: SubmitEvent) {
		e.preventDefault();
		if (cart.items.length === 0) {
			toast.error('Your cart is empty');
			return;
		}

		errorMessage = '';
		submitting = true;

		const requestPayload = {
			customerDetails: {
				name: name.trim(),
				phone: phone.trim(),
				email: email.trim(),
				deliveryType,
				address: deliveryType === 'PICKUP' ? 'Store Pickup' : address.trim(),
				city: deliveryType === 'PICKUP' ? '' : city.trim(),
				state: deliveryType === 'PICKUP' ? '' : stateName.trim(),
				pincode: deliveryType === 'PICKUP' ? '' : pincode.trim(),
				notes: notes.trim()
			},
			items: cart.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
			couponCode: cart.couponCode || null
		};

		try {
			if (paymentMethod === 'WHATSAPP') {
				const res = await fetch('/api/orders/whatsapp', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(requestPayload)
				});
				const payload = await res.json();
				if (!res.ok) throw new Error(payload.error || 'Could not create WhatsApp order');

				cart.clear();
				window.open(payload.whatsappUrl, '_blank', 'noopener,noreferrer');
				toast.success('Order recorded! Please send the pre-filled WhatsApp message to confirm.');
				await goto(`/order/${payload.orderId}?token=${encodeURIComponent(payload.viewToken)}`);
				return;
			}

			// Razorpay Flow
			const loaded = await loadRazorpayScript();
			if (!loaded) {
				throw new Error('Could not load Razorpay Checkout script. Check your internet connection.');
			}

			const createRes = await fetch('/api/payments/razorpay/create-order', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(requestPayload)
			});
			const createPayload = await createRes.json();
			if (!createRes.ok) {
				throw new Error(createPayload.error || 'Could not initiate payment');
			}

			const RazorpayConstructor = (
				window as unknown as {
					Razorpay: new (opts: Record<string, unknown>) => {
						open: () => void;
						on: (event: string, cb: (resp: Record<string, unknown>) => void) => void;
					};
				}
			).Razorpay;

			const rzp = new RazorpayConstructor({
				key: createPayload.keyId,
				amount: createPayload.amount,
				currency: createPayload.currency,
				name: BRAND.name,
				description: `Order ${createPayload.orderId}`,
				order_id: createPayload.razorpayOrderId,
				prefill: {
					name: name.trim(),
					email: email.trim(),
					contact: phone.trim()
				},
				theme: {
					color: '#5C1626'
				},
				handler: async (response: Record<string, string>) => {
					try {
						const verifyRes = await fetch('/api/payments/razorpay/verify', {
							method: 'POST',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify({
								orderId: createPayload.orderId,
								razorpay_order_id: response.razorpay_order_id,
								razorpay_payment_id: response.razorpay_payment_id,
								razorpay_signature: response.razorpay_signature
							})
						});
						const verifyPayload = await verifyRes.json();
						if (!verifyRes.ok) {
							throw new Error(verifyPayload.error || 'Payment verification failed');
						}

						cart.clear();
						toast.success('Payment verified and order confirmed!');
						await goto(
							`/order/${createPayload.orderId}?token=${encodeURIComponent(createPayload.viewToken)}`
						);
					} catch (verifyErr) {
						errorMessage =
							verifyErr instanceof Error ? verifyErr.message : 'Payment verification failed';
						toast.error(errorMessage);
						submitting = false;
					}
				},
				modal: {
					ondismiss: async () => {
						await fetch('/api/payments/razorpay/failed', {
							method: 'POST',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify({
								orderId: createPayload.orderId,
								viewToken: createPayload.viewToken,
								reason: 'Customer closed payment window'
							})
						}).catch(() => {});
						submitting = false;
						toast.info('Payment cancelled. Your items are still in your cart.');
					}
				}
			});

			rzp.on('payment.failed', async (resp: Record<string, unknown>) => {
				const errObj = resp.error as Record<string, string> | undefined;
				await fetch('/api/payments/razorpay/failed', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						orderId: createPayload.orderId,
						viewToken: createPayload.viewToken,
						reason: errObj?.description || 'Razorpay payment failed'
					})
				}).catch(() => {});
				errorMessage = errObj?.description || 'Payment failed. Please try again.';
				toast.error(errorMessage);
				submitting = false;
			});

			rzp.open();
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Checkout error';
			toast.error(errorMessage);
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>Checkout | {BRAND.name}</title>
</svelte:head>

<section class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
	<h1 class="font-serif text-4xl font-bold text-ink">Checkout</h1>

	{#if cart.items.length === 0}
		<div class="mt-8 rounded-3xl border border-border bg-cream/40 p-12 text-center">
			<ShoppingBag class="mx-auto h-10 w-10 text-burgundy/60" />
			<p class="mt-4 font-serif text-2xl font-semibold text-ink">Your cart is empty</p>
			<a
				href="/shop"
				class="mt-5 inline-block rounded-full bg-burgundy px-6 py-2.5 text-sm font-semibold text-offwhite"
			>
				Return to Shop
			</a>
		</div>
	{:else}
		<form onsubmit={handleCheckout} class="mt-8 grid gap-8 lg:grid-cols-12">
			<!-- Left: Delivery & Payment Details -->
			<div class="space-y-6 lg:col-span-7">
				{#if data.profile?.addresses && data.profile.addresses.length > 0}
					<div class="rounded-2xl border border-border bg-cream/55 p-5">
						<p class="text-xs font-semibold uppercase tracking-wider text-burgundy">
							Use a Saved Address
						</p>
						<div class="mt-3 flex flex-wrap gap-2">
							{#each data.profile.addresses as addr}
								<button
									type="button"
									onclick={() => applySavedAddress(addr)}
									class="rounded-xl border border-border bg-white px-3.5 py-2 text-left text-xs hover:border-burgundy"
								>
									<span class="font-bold text-burgundy">{addr.label}</span> · {addr.city} ({addr.pincode})
								</button>
							{/each}
						</div>
					</div>
				{/if}

				<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
					<h2 class="font-serif text-2xl font-bold text-ink">Fulfilment & Delivery Details</h2>

					<div class="mt-4 grid gap-3 sm:grid-cols-2">
						<label
							class="flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-all {deliveryType ===
							'DELIVERY'
								? 'border-burgundy bg-cream/55'
								: 'border-border hover:bg-offwhite'}"
						>
							<input
								type="radio"
								name="deliveryType"
								value="DELIVERY"
								bind:group={deliveryType}
								class="mt-1 accent-burgundy"
							/>
							<div>
								<div class="flex items-center gap-1.5 text-sm font-bold text-ink">
									<Truck class="h-4 w-4 text-burgundy" />
									Home Delivery
								</div>
								<p class="mt-0.5 text-xs text-muted">Delivered to your address</p>
							</div>
						</label>

						<label
							class="flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-all {deliveryType ===
							'PICKUP'
								? 'border-burgundy bg-cream/55'
								: 'border-border hover:bg-offwhite'}"
						>
							<input
								type="radio"
								name="deliveryType"
								value="PICKUP"
								bind:group={deliveryType}
								class="mt-1 accent-burgundy"
							/>
							<div>
								<div class="flex items-center gap-1.5 text-sm font-bold text-ink">
									<Store class="h-4 w-4 text-burgundy" />
									Store Pickup (₹0)
								</div>
								<p class="mt-0.5 text-xs text-muted">Collect directly from us</p>
							</div>
						</label>
					</div>

					<div class="mt-5 grid gap-4 sm:grid-cols-2">
						<div>
							<label for="c-name" class="block text-xs font-semibold uppercase text-muted">
								Full Name *
							</label>
							<input
								id="c-name"
								type="text"
								bind:value={name}
								required
								minlength="2"
								class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
							/>
						</div>
						<div>
							<label for="c-phone" class="block text-xs font-semibold uppercase text-muted">
								Mobile Number *
							</label>
							<input
								id="c-phone"
								type="tel"
								bind:value={phone}
								required
								placeholder="10-digit mobile"
								class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
							/>
						</div>
						<div class="sm:col-span-2">
							<label for="c-email" class="block text-xs font-semibold uppercase text-muted">
								Email Address *
							</label>
							<input
								id="c-email"
								type="email"
								bind:value={email}
								required
								class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
							/>
						</div>
						{#if deliveryType === 'DELIVERY'}
							<div class="sm:col-span-2">
								<label for="c-addr" class="block text-xs font-semibold uppercase text-muted">
									Delivery Address *
								</label>
								<textarea
									id="c-addr"
									bind:value={address}
									rows="2"
									required
									minlength="8"
									placeholder="House/Flat no., Street, Area, Landmark"
									class="mt-1.5 w-full rounded-xl border border-border bg-offwhite p-3 text-sm"
								></textarea>
							</div>
							<div>
								<label for="c-city" class="block text-xs font-semibold uppercase text-muted">
									City *
								</label>
								<input
									id="c-city"
									type="text"
									bind:value={city}
									required
									class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
								/>
							</div>
							<div>
								<label for="c-state" class="block text-xs font-semibold uppercase text-muted">
									State *
								</label>
								<input
									id="c-state"
									type="text"
									bind:value={stateName}
									required
									class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
								/>
							</div>
							<div>
								<label for="c-pin" class="block text-xs font-semibold uppercase text-muted">
									PIN Code *
								</label>
								<input
									id="c-pin"
									type="text"
									bind:value={pincode}
									required
									pattern="[1-9][0-9]{5}"
									placeholder="6-digit PIN code"
									class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
								/>
							</div>
						{:else if data.settings.storeAddress}
							<div class="sm:col-span-2 rounded-xl border border-border bg-cream/55 p-3.5 text-xs text-ink">
								<strong class="text-burgundy">Pickup Location:</strong> {data.settings.storeAddress}
							</div>
						{/if}
						<div class={deliveryType === 'PICKUP' ? 'sm:col-span-2' : ''}>
							<label for="c-notes" class="block text-xs font-semibold uppercase text-muted">
								Order / Gift Notes (Optional)
							</label>
							<input
								id="c-notes"
								type="text"
								bind:value={notes}
								placeholder="Gift message or delivery note"
								class="mt-1.5 w-full rounded-xl border border-border bg-offwhite px-3.5 py-2.5 text-sm"
							/>
						</div>
					</div>
				</div>

				<!-- Payment Method -->
				<div class="rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
					<h2 class="font-serif text-2xl font-bold text-ink">Payment Method</h2>

					<div class="mt-4 grid gap-3 sm:grid-cols-2">
						<label
							class="flex items-start gap-3 rounded-2xl border p-4 transition-all {!data.razorpayEnabled
								? 'cursor-not-allowed border-border bg-stone-100/80 opacity-65'
								: paymentMethod === 'RAZORPAY'
									? 'cursor-pointer border-burgundy bg-cream/55'
									: 'cursor-pointer border-border hover:bg-offwhite'}"
						>
							<input
								type="radio"
								name="paymentMethod"
								value="RAZORPAY"
								disabled={!data.razorpayEnabled}
								bind:group={paymentMethod}
								class="mt-1 accent-burgundy"
							/>
							<div>
								<div class="flex items-center gap-1.5 text-sm font-bold text-ink">
									<CreditCard class="h-4 w-4 text-burgundy" />
									Pay Online (Razorpay)
								</div>
								<p class="mt-1 text-xs text-muted">
									{data.razorpayEnabled
										? 'UPI, Credit/Debit Cards, Netbanking & Wallets.'
										: 'Currently unavailable — please order via WhatsApp.'}
								</p>
							</div>
						</label>

						<label
							class="flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-all {paymentMethod ===
							'WHATSAPP'
								? 'border-burgundy bg-cream/55'
								: 'border-border hover:bg-offwhite'}"
						>
							<input
								type="radio"
								name="paymentMethod"
								value="WHATSAPP"
								bind:group={paymentMethod}
								class="mt-1 accent-burgundy"
							/>
							<div>
								<div class="flex items-center gap-1.5 text-sm font-bold text-ink">
									<MessageCircle class="h-4 w-4 text-burgundy" />
									Order via WhatsApp
								</div>
								<p class="mt-1 text-xs text-muted">
									Saves your order and opens WhatsApp ({BRAND.whatsappDisplay}) to confirm.
								</p>
							</div>
						</label>
					</div>

					{#if errorMessage}
						<div class="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900">
							{errorMessage}
						</div>
					{/if}
				</div>
			</div>

			<!-- Right: Order Summary -->
			<div class="lg:col-span-5">
				<div class="sticky top-24 rounded-2xl border border-border bg-white p-6 shadow-(--shadow-card)">
					<h2 class="font-serif text-2xl font-bold text-ink">Order Summary</h2>

					<ul class="mt-4 divide-y divide-border text-sm">
						{#each cart.items as item (item.productId)}
							<li class="flex items-center justify-between gap-3 py-3">
								<div>
									<p class="font-medium text-ink">
										{item.quantity} × {item.name}
									</p>
									<p class="text-xs text-muted">{item.flavour} · {item.weight}</p>
								</div>
								<span class="font-semibold text-ink">
									{formatINR(item.price * item.quantity)}
								</span>
							</li>
						{/each}
					</ul>

					<dl class="mt-4 space-y-2.5 border-t border-border pt-4 text-sm">
						<div class="flex justify-between">
							<dt class="text-muted">Subtotal</dt>
							<dd class="font-semibold">{formatINR(cart.subtotal)}</dd>
						</div>
						{#if cart.discountAmount > 0}
							<div class="flex justify-between text-emerald-800">
								<dt>Discount ({cart.couponCode})</dt>
								<dd class="font-semibold">-{formatINR(cart.discountAmount)}</dd>
							</div>
						{/if}
						<div class="flex justify-between">
							<dt class="text-muted">Delivery Charge</dt>
							<dd class="font-semibold">
								{shippingCharge === 0 ? '₹0' : formatINR(shippingCharge)}
							</dd>
						</div>
						<div class="flex justify-between border-t border-border pt-3 text-lg font-bold text-burgundy">
							<dt>Final Total</dt>
							<dd>{formatINR(finalTotal)}</dd>
						</div>
					</dl>

					<button
						type="submit"
						disabled={submitting}
						class="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-burgundy py-3.5 text-sm font-semibold text-offwhite transition-all hover:bg-burgundy-dark disabled:opacity-50"
					>
						{#if paymentMethod === 'RAZORPAY'}
							<Lock class="h-4 w-4" />
							{submitting ? 'Initiating Payment...' : `Pay ${formatINR(finalTotal)} Securely`}
						{:else}
							<MessageCircle class="h-4 w-4" />
							{submitting ? 'Saving Order...' : 'Place Order & Open WhatsApp'}
						{/if}
					</button>

					<p class="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted">
						<ShieldCheck class="h-3.5 w-3.5 text-burgundy" />
						All prices & stock are verified securely on our server.
					</p>
				</div>
			</div>
		</form>
	{/if}
</section>

