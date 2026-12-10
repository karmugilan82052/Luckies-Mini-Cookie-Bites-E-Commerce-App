import { describe, expect, it, vi } from 'vitest';

const callLog: string[] = [];
const updatedDocs: Array<{ id: string; data: Record<string, unknown> }> = [];

vi.mock('#lib/firebase/admin', () => {
	const mockOrder = {
		exists: true,
		data: () => ({
			orderId: 'LMCB-TEST-3ITEMS',
			orderStatus: 'DELIVERED',
			items: [
				{ productId: 'prod-1', quantity: 1 },
				{ productId: 'prod-2', quantity: 2 },
				{ productId: 'prod-3', quantity: 1 }
			]
		})
	};

	const makeProdSnap = (id: string, stock: number) => ({
		exists: true,
		ref: { id },
		data: () => ({ stock })
	});

	const tx = {
		get: async (ref: { id: string }) => {
			callLog.push(`read:${ref.id}`);
			return mockOrder;
		},
		getAll: async (...refs: Array<{ id: string }>) => {
			for (const ref of refs) callLog.push(`read:${ref.id}`);
			return refs.map((ref, idx) => makeProdSnap(ref.id, 10 + idx));
		},
		update: (ref: { id: string }, data: Record<string, unknown>) => {
			callLog.push(`write:${ref.id}`);
			updatedDocs.push({ id: ref.id, data });
		}
	};

	const db = {
		collection: (name: string) => ({
			doc: (id: string) => ({ id: `${name}/${id}` })
		}),
		runTransaction: async <T>(fn: (t: typeof tx) => Promise<T>) => fn(tx)
	};

	return {
		getAdminDb: () => db,
		isFirebaseAdminConfigured: () => true
	};
});

import { restoreOrderStock } from '#lib/server/orders';

describe('restoreOrderStock', () => {
	it('executes all Firestore transaction reads before any writes for multi-item orders', async () => {
		callLog.length = 0;
		updatedDocs.length = 0;

		await restoreOrderStock('LMCB-TEST-3ITEMS');

		const firstWriteIndex = callLog.findIndex((entry) => entry.startsWith('write:'));
		const lastReadIndex = callLog.findLastIndex((entry) => entry.startsWith('read:'));

		expect(firstWriteIndex).toBeGreaterThan(-1);
		expect(lastReadIndex).toBeLessThan(firstWriteIndex);
		expect(updatedDocs.find((d) => d.id === 'products/prod-2')?.data.stock).toBe(13);
		expect(updatedDocs.find((d) => d.id === 'orders/LMCB-TEST-3ITEMS')?.data.stockRestored).toBe(
			true
		);
	});
});
