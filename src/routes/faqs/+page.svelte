<script lang="ts">
	import { BRAND } from '#lib/config/brand';

	const faqs = [
		{
			q: 'What flavours and pack sizes are available?',
			a: 'We offer Pista, Badam, Chocolate, Red Velvet, and Coffee mini cookie bites in 50g, 100g, 250g, and 500g packs, along with Chocolate dips, Nutella dips, takeaway packs, gift boxes, and custom gift hampers.'
		},
		{
			q: 'How can I place an order?',
			a: 'You can add items to your cart and pay securely online via Razorpay (UPI, cards, and supported methods) or choose WhatsApp checkout to place an order record and confirm directly with us on WhatsApp.'
		},
		{
			q: 'Can I customize a gift hamper for an event or occasion?',
			a: `Yes! Select our Custom Gift Hamper or reach out directly on WhatsApp (${BRAND.whatsappDisplay}) so we can tailor flavours, dips, and packaging to your occasion.`
		},
		{
			q: 'How do I track my order status?',
			a: 'Signed-in customers can view real-time order statuses (New, Confirmed, Preparing, Dispatched, Delivered) inside My Account or using their unique order tracking link.'
		}
	];
</script>

<svelte:head>
	<title>FAQs | {BRAND.name}</title>
</svelte:head>

<section class="bakery-band border-b border-border py-16">
	<div class="mx-auto max-w-3xl px-4 text-center sm:px-6">
		<p class="text-xs font-semibold tracking-[0.2em] uppercase text-gold-dark">Help Centre</p>
		<h1 class="mt-2 font-serif text-4xl font-bold text-ink sm:text-5xl">
			Frequently Asked Questions
		</h1>
	</div>
</section>

<section class="mx-auto max-w-3xl space-y-4 px-4 py-14 sm:px-6">
	{#each faqs as item}
		<details class="group rounded-2xl border border-border bg-white p-6">
			<summary class="cursor-pointer font-serif text-xl font-semibold text-ink list-none">
				{item.q}
			</summary>
			<p class="mt-3 text-sm leading-relaxed text-muted">{item.a}</p>
		</details>
	{/each}
</section>

