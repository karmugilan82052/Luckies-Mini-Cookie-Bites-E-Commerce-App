import { browser } from '$app/env';
import type { CartItem, Product } from '#lib/types';

const STORAGE_KEY = 'luckies_cart_v1';

class CartStore {
	items = $state<CartItem[]>([]);
	isOpen = $state(false);
	couponCode = $state<string>('');
	discountAmount = $state<number>(0);
	giftNote = $state<string>('');

	count = $derived(this.items.reduce((sum, item) => sum + item.quantity, 0));
	subtotal = $derived(
		this.items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0)
	);

	constructor() {
		if (browser) {
			try {
				const raw = localStorage.getItem(STORAGE_KEY);
				if (raw) {
					const parsed = JSON.parse(raw);
					if (Array.isArray(parsed)) {
						this.items = parsed;
					}
				}
			} catch {
				this.items = [];
			}
		}
	}

	private persist() {
		if (browser) {
			try {
				localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
			} catch {
				// Ignore storage quota errors
			}
		}
	}

	/** Syncs localStorage cart items with latest active server product prices and stock. */
	syncWithCatalogue(products: Product[]) {
		if (!products || products.length === 0 || this.items.length === 0) return;
		const byId = new Map(products.map((p) => [p.id, p]));
		let changed = false;

		const nextItems: CartItem[] = [];
		for (const item of this.items) {
			const live = byId.get(item.productId);
			if (!live || !live.active || live.stock <= 0) {
				changed = true;
				continue;
			}
			const clampedQty = Math.min(Math.max(1, item.quantity), live.stock);
			if (
				item.price !== live.price ||
				item.maxStock !== live.stock ||
				item.quantity !== clampedQty ||
				item.name !== live.name
			) {
				changed = true;
			}
			nextItems.push({
				...item,
				name: live.name,
				slug: live.slug,
				flavour: live.flavour,
				weight: live.weight,
				price: live.price,
				image: live.images?.[0] ?? item.image,
				maxStock: live.stock,
				quantity: clampedQty
			});
		}

		if (changed) {
			this.items = nextItems;
			if (this.items.length === 0) {
				this.clearCoupon();
			} else if (this.discountAmount > this.subtotal) {
				this.discountAmount = this.subtotal;
			}
			this.persist();
		}
	}

	open() {
		this.isOpen = true;
	}

	close() {
		this.isOpen = false;
	}

	toggle() {
		this.isOpen = !this.isOpen;
	}

	addItem(product: Product, quantity = 1) {
		if (!product.active || product.stock <= 0) return false;
		const existing = this.items.find((i) => i.productId === product.id);
		const safeQty = Math.max(1, Math.min(quantity, product.stock));

		if (existing) {
			const nextQty = Math.min(existing.quantity + safeQty, product.stock);
			this.items = this.items.map((i) =>
				i.productId === product.id
					? {
							...i,
							price: product.price,
							maxStock: product.stock,
							quantity: nextQty
						}
					: i
			);
		} else {
			this.items = [
				...this.items,
				{
					productId: product.id,
					name: product.name,
					slug: product.slug,
					flavour: product.flavour,
					weight: product.weight,
					price: product.price,
					image: product.images?.[0] ?? '',
					quantity: safeQty,
					maxStock: product.stock
				}
			];
		}

		this.persist();
		return true;
	}

	updateQuantity(productId: string, quantity: number) {
		if (quantity <= 0) {
			this.removeItem(productId);
			return;
		}
		this.items = this.items.map((i) =>
			i.productId === productId
				? { ...i, quantity: Math.min(Math.max(1, quantity), i.maxStock || 50) }
				: i
		);
		if (this.discountAmount > this.subtotal) {
			this.discountAmount = this.subtotal;
		}
		this.persist();
	}

	removeItem(productId: string) {
		this.items = this.items.filter((i) => i.productId !== productId);
		if (this.items.length === 0) {
			this.clearCoupon();
		} else if (this.discountAmount > this.subtotal) {
			this.discountAmount = this.subtotal;
		}
		this.persist();
	}

	setCoupon(code: string, discountAmount: number) {
		this.couponCode = code;
		this.discountAmount = discountAmount;
	}

	setGiftNote(note: string) {
		this.giftNote = note;
	}

	clearCoupon() {
		this.couponCode = '';
		this.discountAmount = 0;
	}

	clear() {
		this.items = [];
		this.giftNote = '';
		this.clearCoupon();
		this.persist();
	}
}

export const cart = new CartStore();
