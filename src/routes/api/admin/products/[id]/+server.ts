import { json, type RequestHandler } from '@sveltejs/kit';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { invalidateCatalogueCache } from '#lib/server/catalogue';
import { productInputSchema } from '#lib/validation/schemas';

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const id = params.id;
	if (!id) {
		return json({ error: 'Missing product ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => null);
	const parsed = productInputSchema.partial().safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid product update' },
			{ status: 400 }
		);
	}

	const db = getAdminDb();
	const ref = db.collection('products').doc(id);
	const snap = await ref.get();
	if (!snap.exists) {
		return json({ error: 'Product not found' }, { status: 404 });
	}

	await ref.update({
		...parsed.data,
		updatedAt: Date.now()
	});
	invalidateCatalogueCache();
	invalidateAdminDataCache('products');

	const updated = await ref.get();
	return json({ product: updated.data() });
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const id = params.id;
	if (!id) {
		return json({ error: 'Missing product ID' }, { status: 400 });
	}

	const db = getAdminDb();
	await db.collection('products').doc(id).delete();
	invalidateCatalogueCache();
	invalidateAdminDataCache('products');
	return json({ ok: true });
};

