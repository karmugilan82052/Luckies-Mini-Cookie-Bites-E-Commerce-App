<script lang="ts">
  import { Mail, MapPin, MessageCircle, ShieldCheck } from "@lucide/svelte";
  import InstagramIcon from "#lib/components/ui/InstagramIcon.svelte";
  import ThemeSwitcher from "#lib/components/ui/ThemeSwitcher.svelte";
  import { BRAND } from "#lib/config/brand";
  import type { StoreSettings } from "#lib/types";

  interface Props {
    settings: StoreSettings;
  }

  let { settings }: Props = $props();
</script>

<footer class="border-t-4 border-gold bg-burgundy text-cream">
  <div class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
    <div class="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
      <!-- Brand Column -->
      <div class="lg:col-span-4">
        <a href="/" class="inline-flex items-center gap-3">
          <img
            src="/images/shop-logo.jpg"
            alt="{BRAND.name} logo"
            class="h-13 w-13 rounded-full border-2 border-gold bg-white object-cover shadow-sm"
          />
          <div>
            <h2 class="font-serif text-2xl font-bold text-offwhite">
              {BRAND.name}
            </h2>
            <p
              class="text-xs font-semibold tracking-widest uppercase text-gold-light"
            >
              {BRAND.tagline}
            </p>
          </div>
        </a>
        <p class="mt-4 max-w-sm text-sm leading-relaxed text-cream/85">
          Mini Cookies, Bakery & Gift Hampers crafted for everyday cravings and
          memorable gifting.
        </p>
        <div class="mt-6 flex flex-wrap items-center gap-3">
          <a
            href={BRAND.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-burgundy-dark/60 px-4 py-2 text-xs font-semibold text-offwhite transition-all hover:border-gold hover:bg-gold hover:text-ink"
          >
            <InstagramIcon class="h-3.5 w-3.5" />
            {BRAND.instagramHandle}
          </a>
          <a
            href={BRAND.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-burgundy-dark/60 px-4 py-2 text-xs font-semibold text-offwhite transition-all hover:border-gold hover:bg-gold hover:text-ink"
          >
            <MessageCircle class="h-3.5 w-3.5" />
            WhatsApp
          </a>
        </div>
      </div>

      <!-- Explore -->
      <div class="lg:col-span-2">
        <h3
          class="text-xs font-bold tracking-[0.2em] uppercase text-gold-light"
        >
          Explore
        </h3>
        <ul class="mt-4 space-y-2.5 text-sm text-cream/85">
          <li>
            <a href="/shop" class="transition-colors hover:text-gold-light">
              All Products
            </a>
          </li>
          <li>
            <a
              href="/shop?category=Mini+Cookies"
              class="transition-colors hover:text-gold-light"
            >
              Mini Cookies
            </a>
          </li>
          <li>
            <a
              href="/shop?category=Chocolate+Dips+%26+Spreads"
              class="transition-colors hover:text-gold-light"
            >
              Chocolate Dips & Nutella
            </a>
          </li>
          <li>
            <a
              href="/shop?category=Gift+Boxes"
              class="transition-colors hover:text-gold-light"
            >
              Gift Boxes
            </a>
          </li>
          <li>
            <a
              href="/shop?category=Custom+Gift+Hampers"
              class="transition-colors hover:text-gold-light"
            >
              Custom Gift Hampers
            </a>
          </li>
        </ul>
      </div>

      <!-- Customer Care & Policies -->
      <div class="lg:col-span-3">
        <h3
          class="text-xs font-bold tracking-[0.2em] uppercase text-gold-light"
        >
          Information & Policies
        </h3>
        <ul class="mt-4 space-y-2.5 text-sm text-cream/85">
          <li>
            <a href="/about" class="transition-colors hover:text-gold-light">
              About Us
            </a>
          </li>
          <li>
            <a href="/contact" class="transition-colors hover:text-gold-light">
              Contact Us
            </a>
          </li>
          <li>
            <a href="/faqs" class="transition-colors hover:text-gold-light">
              FAQs
            </a>
          </li>
          <li>
            <a
              href="/policies/privacy"
              class="transition-colors hover:text-gold-light"
            >
              Privacy Policy
            </a>
          </li>
          <li>
            <a
              href="/policies/terms"
              class="transition-colors hover:text-gold-light"
            >
              Terms & Conditions
            </a>
          </li>
          <li>
            <a
              href="/policies/shipping"
              class="transition-colors hover:text-gold-light"
            >
              Shipping Policy
            </a>
          </li>
          <li>
            <a
              href="/policies/refund"
              class="transition-colors hover:text-gold-light"
            >
              Refund & Cancellation Policy
            </a>
          </li>
        </ul>
      </div>

      <!-- Direct Contact -->
      <div class="lg:col-span-3">
        <h3
          class="text-xs font-bold tracking-[0.2em] uppercase text-gold-light"
        >
          Get in Touch
        </h3>
        <ul class="mt-4 space-y-3 text-sm text-cream/85">
          <li class="rounded-xl border border-cream/15 bg-burgundy-dark/50 p-3">
            <span class="block text-xs text-gold-light">Business WhatsApp</span>
            <a
              href={BRAND.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              class="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-offwhite hover:text-gold-light"
            >
              <MessageCircle class="h-3.5 w-3.5 text-gold-light" />
              {BRAND.whatsappDisplay}
            </a>
          </li>
          {#if settings.supportEmail}
            <li class="flex items-start gap-2">
              <Mail class="mt-0.5 h-4 w-4 shrink-0 text-gold-light" />
              <div>
                <span class="block text-xs text-cream/60">Email</span>
                <a
                  href="mailto:{settings.supportEmail}"
                  class="hover:text-gold-light"
                >
                  {settings.supportEmail}
                </a>
              </div>
            </li>
          {/if}
          {#if settings.storeAddress}
            <li class="flex items-start gap-2">
              <MapPin class="mt-0.5 h-4 w-4 shrink-0 text-gold-light" />
              <div>
                <span class="block text-xs text-cream/60">Location</span>
                <span>{settings.storeAddress}</span>
              </div>
            </li>
          {/if}
          {#if settings.fssaiNumber}
            <li class="flex items-start gap-2">
              <ShieldCheck class="mt-0.5 h-4 w-4 shrink-0 text-gold-light" />
              <div>
                <span class="block text-xs text-cream/60">FSSAI</span>
                <span>{settings.fssaiNumber}</span>
              </div>
            </li>
          {/if}
        </ul>
      </div>
    </div>

    <div
      class="mt-12 flex flex-col items-center justify-between gap-4 border-t border-cream/15 pt-6 text-xs text-cream/75 md:flex-row"
    >
      <p>
        © {new Date().getFullYear()}
        {settings.legalEntityName || BRAND.name}. All rights reserved.
      </p>
      <ThemeSwitcher />
      <p class="font-medium text-gold-light">{BRAND.tagline}</p>
    </div>
  </div>
</footer>
