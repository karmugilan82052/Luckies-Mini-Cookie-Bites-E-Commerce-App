import type { SessionUser } from '#lib/types';

class AuthStore {
	user = $state<SessionUser | null>(null);
	ready = $state(false);

	setUser(user: SessionUser | null) {
		this.user = user;
		this.ready = true;
	}
}

export const authStore = new AuthStore();

