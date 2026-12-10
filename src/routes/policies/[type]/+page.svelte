<script lang="ts">
	import type { PageProps } from './$types';
	import { BRAND } from '#lib/config/brand';

	let { data }: PageProps = $props();

	const titles: Record<string, string> = {
		privacy: 'Privacy Policy',
		terms: 'Terms & Conditions',
		shipping: 'Shipping Policy',
		refund: 'Refund & Cancellation Policy'
	};
</script>

<svelte:head>
	<title>{titles[data.type]} | {BRAND.name}</title>
</svelte:head>

<section class="border-b border-border bg-cream/55 py-14">
	<div class="mx-auto max-w-3xl px-4 sm:px-6">
		<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">Store Policies</p>
		<h1 class="mt-2 font-serif text-4xl font-bold text-ink">{titles[data.type]}</h1>
	</div>
</section>

<section class="mx-auto max-w-3xl space-y-5 px-4 py-12 text-sm leading-relaxed text-muted sm:px-6">
	{#if data.type === 'privacy'}
		<p>
			{data.settings.legalEntityName || BRAND.name} collects only the customer information required to
			process orders, coordinate deliveries, and maintain your customer account (such as name,
			mobile number, email address, and delivery address).
		</p>
		<p>
			Online card and UPI payments are processed securely by Razorpay. We do not store card numbers,
			CVV, or UPI PINs on our servers.
		</p>
		<p>
			For privacy inquiries or data deletion requests, contact us via WhatsApp at
			{BRAND.whatsappDisplay}{data.settings.supportEmail ? ` or ${data.settings.supportEmail}` : ''}.
		</p>
	{:else if data.type === 'terms'}
		<p>
			All orders placed on {BRAND.name} are subject to product availability and confirmation.
			Product prices, pack sizes, and active offers are displayed in Indian Rupees (INR) and may be
			updated by the store administrator.
		</p>
		<p>
			Orders placed via WhatsApp checkout create a pending order reference and are confirmed once the
			business acknowledges the order details on WhatsApp ({BRAND.whatsappDisplay}).
		</p>
	{:else if data.type === 'shipping'}
		<p>
			Applicable delivery charges are displayed transparently in your cart and checkout summary prior
			to payment. {data.settings.serviceableInfo}
		</p>
		<p>
			Once your order transitions from <strong>Confirmed</strong> and <strong>Preparing</strong> to
			<strong>Dispatched</strong>, you can monitor status updates in your customer account or order
			tracking link.
		</p>
	{:else if data.type === 'refund'}
		<p>
			Cancellation requests prior to order preparation can be raised by contacting us on WhatsApp at
			{BRAND.whatsappDisplay} with your unique order ID.
		</p>
		<p>
			For verified online Razorpay payments where a refund is approved by the business, refunds are
			initiated back to the original payment method through Razorpay and tracked under the
			<strong>REFUND</strong> status in your order history.
		</p>
	{/if}
</section>

