import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import type { Order } from '#lib/types';

const linkSchema = z.object({
	email: z.string().trim().email('Enter a valid registered customer email')
});

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const adminUser = requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const orderId = params.orderId;
	if (!orderId) {
		return json({ error: 'Missing order ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => null);
	const parsed = linkSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid customer email' },
			{ status: 400 }
		);
	}

	const db = getAdminDb();
	const userSnap = await db
		.collection('users')
		.where('email', '==', parsed.data.email)
		.limit(1)
		.get();

	if (userSnap.empty) {
		return json(
			{ error: `No registered customer account found with email ${parsed.data.email}` },
			{ status: 404 }
		);
	}

	const targetUid = userSnap.docs[0].id;
	const orderRef = db.collection('orders').doc(orderId);
	const orderSnap = await orderRef.get();
	if (!orderSnap.exists) {
		return json({ error: 'Order not found' }, { status: 404 });
	}

	const order = orderSnap.data() as Order;
	const now = Date.now();

	await orderRef.update({
		customerId: targetUid,
		updatedAt: now,
		statusHistory: [
			...(order.statusHistory ?? []),
			{
				status: order.orderStatus,
				note: `Linked guest order to registered account ${parsed.data.email}`,
				updatedAt: now,
				updatedBy: adminUser.email || adminUser.uid
			}
		]
	});
	invalidateAdminDataCache('orders');

	return json({ ok: true, customerId: targetUid, email: parsed.data.email });
};
