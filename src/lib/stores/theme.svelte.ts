import { browser } from '$app/env';
import type { StoreTheme } from '#lib/types';

export interface ThemeOption {
	id: StoreTheme;
	name: string;
	subtitle: string;
	primaryHex: string;
	creamHex: string;
	goldHex: string;
}

export const STORE_THEMES: ThemeOption[] = [
	{
		id: 'burgundy',
		name: 'Royal Burgundy',
		subtitle: 'Deep Burgundy · Warm Cream · Soft Gold',
		primaryHex: '#5C1626',
		creamHex: '#F5EDE0',
		goldHex: '#C69F54'
	},
	{
		id: 'espresso',
		name: 'Midnight Espresso',
		subtitle: 'Roasted Cocoa · Champagne · Gold',
		primaryHex: '#361D17',
		creamHex: '#F4EBE1',
		goldHex: '#D2A354'
	},
	{
		id: 'pistachio',
		name: 'Pistachio Patisserie',
		subtitle: 'Forest Sage · Almond Cream · Antique Gold',
		primaryHex: '#1E3B2F',
		creamHex: '#EEF2E6',
		goldHex: '#C8A253'
	},
	{
		id: 'velvet',
		name: 'Velvet Rose',
		subtitle: 'Crimson Velvet · Blush Cream · Caramel',
		primaryHex: '#751B31',
		creamHex: '#F9ECEF',
		goldHex: '#CF9C52'
	}
];

const THEME_KEY = 'luckies_theme_override_v1';

class ThemeStore {
	active = $state<StoreTheme>('burgundy');
	private initialized = false;

	init(serverDefault: StoreTheme = 'burgundy') {
		if (!this.initialized) {
			if (browser) {
				const saved = localStorage.getItem(THEME_KEY) as StoreTheme | null;
				if (saved && STORE_THEMES.some((t) => t.id === saved)) {
					this.active = saved;
				} else {
					this.active = serverDefault;
				}
			} else {
				this.active = serverDefault;
			}
			this.initialized = true;
		}
	}

	select(theme: StoreTheme) {
		this.active = theme;
		if (browser) {
			try {
				localStorage.setItem(THEME_KEY, theme);
			} catch {
				// Ignore storage errors
			}
		}
	}
}

export const themeStore = new ThemeStore();

