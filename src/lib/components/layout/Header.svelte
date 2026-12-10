<script lang="ts">
  import { page } from "$app/state";
  import { LogOut, Menu, X, ShoppingBag, User, Search } from "@lucide/svelte";
  import { BRAND } from "#lib/config/brand";
  import { logoutCustomer } from "#lib/services/auth-client";
  import { cart } from "#lib/stores/cart.svelte";
  import type { SessionUser } from "#lib/types";

  interface Props {
    user: SessionUser | null;
    announcement?: string;
  }

  let { user, announcement = "" }: Props = $props();
  let mobileOpen = $state(false);

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/shop", label: "Shop" },
    { href: "/gift-boxes", label: "Gift Boxes" },
    { href: "/about", label: "About Us" },
    { href: "/contact", label: "Contact" },
  ];

  function isActive(href: string) {
    const path = page.url.pathname;
    if (href === "/") return path === "/";
    return path === href.split("?")[0];
  }
</script>

{#if announcement}
  <div
    class="print:hidden border-b border-gold/25 bg-burgundy-dark px-4 py-2 text-center text-xs font-medium tracking-wide text-cream"
  >
    <span class="text-gold-light">✦</span>
    <span class="mx-2">{announcement}</span>
    <span class="text-gold-light">✦</span>
  </div>
{/if}

<header
  class="print:hidden sticky top-0 z-40 border-b border-gold/30 bg-offwhite/95 shadow-[0_4px_20px_-8px_rgba(92,22,38,0.12)] backdrop-blur-md"
>
  <div
    class="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"
  >
    <!-- Mobile Menu Trigger -->
    <button
      type="button"
      class="inline-flex items-center justify-center rounded-xl border border-border bg-white p-2 text-ink transition-colors hover:bg-cream lg:hidden"
      onclick={() => (mobileOpen = !mobileOpen)}
      aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
    >
      {#if mobileOpen}
        <X class="h-5 w-5" />
      {:else}
        <Menu class="h-5 w-5" />
      {/if}
    </button>

    <!-- Brand Logo -->
    <a href="/" class="group flex items-center gap-3">
      <img
        src="/images/shop-logo.jpg"
        alt="{BRAND.name} logo"
        class="h-11 w-11 rounded-full border-2 border-gold/80 bg-white object-cover shadow-sm transition-transform duration-300 group-hover:scale-105"
      />
      <div class="leading-none">
        <span
          class="block font-serif text-2xl font-bold tracking-tight text-burgundy sm:text-[1.7rem]"
        >
          {BRAND.shortName}
        </span>
        <span
          class="hidden text-[10px] font-semibold tracking-[0.2em] uppercase text-gold-dark sm:block"
        >
          Mini Cookie Bites
        </span>
      </div>
    </a>

    <!-- Desktop Navigation -->
    <nav aria-label="Main navigation" class="hidden items-center gap-8 lg:flex">
      {#each navLinks as link}
        {@const active = isActive(link.href)}
        <a
          href={link.href}
          class="relative py-1.5 text-sm font-semibold tracking-wide transition-colors {active
            ? 'text-burgundy'
            : 'text-ink/80 hover:text-burgundy'}"
        >
          {link.label}
          {#if active}
            <span
              class="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-gold"
            ></span>
          {/if}
        </a>
      {/each}
    </nav>

    <!-- Right Actions -->
    <div class="flex items-center gap-2 sm:gap-3">
      <a
        href="/shop"
        class="hidden h-9 w-9 items-center justify-center rounded-full border border-border bg-white text-ink/80 transition-colors hover:border-burgundy/40 hover:bg-cream hover:text-burgundy sm:inline-flex"
        aria-label="Search cookies"
      >
        <Search class="h-4 w-4" />
      </a>

      <a
        href="/account"
        class="inline-flex items-center gap-1.5 rounded-full border border-border bg-white p-2 text-ink/85 transition-colors hover:border-burgundy/40 hover:bg-cream hover:text-burgundy sm:px-3.5 sm:py-1.5"
        aria-label="Customer account"
      >
        <User class="h-4 w-4 text-burgundy" />
        <span class="hidden text-xs font-semibold md:inline">
          {user ? user.name?.split(" ")[0] || "Account" : "Sign In"}
        </span>
      </a>

      {#if user}
        <button
          type="button"
          onclick={() => logoutCustomer()}
          title="Sign Out"
          aria-label="Sign out"
          class="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-white text-ink/80 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
        >
          <LogOut class="h-4 w-4" />
        </button>
      {/if}

      <button
        type="button"
        onclick={() => cart.open()}
        class="relative inline-flex items-center gap-2 rounded-full bg-burgundy px-4 py-2 text-xs font-semibold text-offwhite shadow-sm transition-all hover:bg-burgundy-dark active:scale-95"
        aria-label="Open shopping cart"
      >
        <ShoppingBag class="h-4 w-4" />
        <span class="hidden sm:inline">Cart</span>
        {#if cart.count > 0}
          <span
            class="flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1.5 text-[11px] font-bold text-ink"
          >
            {cart.count}
          </span>
        {/if}
      </button>
    </div>
  </div>

  <!-- Mobile Navigation Drawer -->
  {#if mobileOpen}
    <div
      class="border-t border-border bg-offwhite px-4 py-4 shadow-lg lg:hidden"
    >
      <nav class="flex flex-col gap-1.5">
        {#each navLinks as link}
          {@const active = isActive(link.href)}
          <a
            href={link.href}
            onclick={() => (mobileOpen = false)}
            class="flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors {active
              ? 'bg-burgundy text-offwhite'
              : 'text-ink hover:bg-cream hover:text-burgundy'}"
          >
            <span>{link.label}</span>
            {#if active}
              <span class="text-xs text-gold-light">✦</span>
            {/if}
          </a>
        {/each}
      </nav>
    </div>
  {/if}
</header>
