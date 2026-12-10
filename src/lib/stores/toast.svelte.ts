export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
	id: string;
	type: ToastType;
	message: string;
}

class ToastStore {
	items = $state<ToastMessage[]>([]);

	show(message: string, type: ToastType = 'info', duration = 3800) {
		const id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
		this.items = [...this.items, { id, type, message }];
		if (typeof window !== 'undefined' && duration > 0) {
			setTimeout(() => this.dismiss(id), duration);
		}
	}

	success(message: string) {
		this.show(message, 'success');
	}

	error(message: string) {
		this.show(message, 'error', 5200);
	}

	info(message: string) {
		this.show(message, 'info');
	}

	dismiss(id: string) {
		this.items = this.items.filter((t) => t.id !== id);
	}
}

export const toast = new ToastStore();

