import { json, type RequestHandler } from '@sveltejs/kit';
import {
	getAdminAuth,
	getAdminDb,
	getAdminStorage,
	isFirebaseAdminConfigured
} from '#lib/firebase/admin';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { invalidateUserSessionCaches, requireAdmin } from '#lib/server/auth';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { deleteCustomerSchema } from '#lib/validation/schemas';
import type { Order } from '#lib/types';

async function deleteOrderDocuments(ordersToDelete: Order[]): Promise<number> {
	if (ordersToDelete.length === 0) return 0;
	const db = getAdminDb();

	const invoiceNumbers = new Set<string>();
	const storagePaths = new Set<string>();

	for (const ord of ordersToDelete) {
		if (ord.invoiceNumber) invoiceNumbers.add(ord.invoiceNumber);
		if (ord.invoiceStoragePath) storagePaths.add(ord.invoiceStoragePath);
	}

	// Firestore batches support up to 500 writes
	const refsToDelete: FirebaseFirestore.DocumentReference[] = [
		...ordersToDelete.map((o) => db.collection('orders').doc(o.orderId)),
		...Array.from(invoiceNumbers).map((inv) => db.collection('invoices').doc(inv))
	];

	for (let i = 0; i < refsToDelete.length; i += 400) {
		const chunk = refsToDelete.slice(i, i + 400);
		const batch = db.batch();
		for (const ref of chunk) {
			batch.delete(ref);
		}
		await batch.commit();
	}

	if (storagePaths.size > 0) {
		try {
			const bucket = getAdminStorage().bucket();
			await Promise.allSettled(
				Array.from(storagePaths).map((path) => bucket.file(path).delete({ ignoreNotFound: true }))
			);
		} catch {
			// Storage may be disabled on Spark plan; Firestore cleanup already succeeded
		}
	}

	return ordersToDelete.length;
}

export const DELETE: RequestHandler = async ({ request, locals, getClientAddress }) => {
	const adminUser = requireAdmin(locals);
	const rl = checkRateLimit(
		`admin-del-customer:${adminUser.uid}:${getRateLimitIp(request, getClientAddress)}`,
		20,
		60_000
	);
	if (!rl.allowed) {
		return json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 });
	}

	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin is not configured.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = deleteCustomerSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid delete customer payload.' },
			{ status: 400 }
		);
	}

	const db = getAdminDb();

	if (parsed.data.isGuest) {
		const phoneKey = parsed.data.phoneKey!;
		const ordersSnap = await db.collection('orders').where('customerId', '==', null).get();
		const matchingOrders = ordersSnap.docs
			.map((d) => d.data() as Order)
			.filter((o) => {
				const normalized = (o.customerDetails?.phone ?? '').replace(/\D/g, '').slice(-10);
				return (normalized || o.orderId) === phoneKey;
			});

		if (matchingOrders.length === 0) {
			return json({ error: 'No matching guest records found.' }, { status: 404 });
		}

		const deletedOrders = await deleteOrderDocuments(matchingOrders);
		invalidateAdminDataCache('orders');
		return json({ ok: true, deletedOrders, deletedUser: false });
	}

	const targetUid = parsed.data.uid!;
	if (targetUid === adminUser.uid) {
		return json({ error: 'You cannot delete your own active admin account.' }, { status: 400 });
	}

	const userRef = db.collection('users').doc(targetUid);
	const userSnap = await userRef.get();
	if (userSnap.exists && userSnap.data()?.role === 'admin') {
		return json({ error: 'Administrator accounts cannot be deleted here.' }, { status: 403 });
	}

	// Revoke/delete Firebase Auth account (ignore if already absent in Auth)
	try {
		await getAdminAuth().deleteUser(targetUid);
	} catch (err: unknown) {
		const code =
			err && typeof err === 'object' && 'code' in err
				? String((err as { code?: unknown }).code)
				: '';
		if (code !== 'auth/user-not-found') {
			throw err;
		}
	}

	if (userSnap.exists) {
		await userRef.delete();
	}

	const ordersSnap = await db.collection('orders').where('customerId', '==', targetUid).get();
	const customerOrders = ordersSnap.docs.map((d) => d.data() as Order);

	let deletedOrders = 0;
	if (parsed.data.deleteOrders) {
		deletedOrders = await deleteOrderDocuments(customerOrders);
	} else if (customerOrders.length > 0) {
		// Anonymize order linkage if keeping accounting records
		for (let i = 0; i < ordersSnap.docs.length; i += 400) {
			const batch = db.batch();
			for (const doc of ordersSnap.docs.slice(i, i + 400)) {
				batch.update(doc.ref, { customerId: null, updatedAt: Date.now() });
			}
			await batch.commit();
		}
	}

	invalidateUserSessionCaches(targetUid);
	invalidateAdminDataCache();

	return json({ ok: true, deletedUser: true, deletedOrders });
};
