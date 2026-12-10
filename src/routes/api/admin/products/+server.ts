import { json, type RequestHandler } from '@sveltejs/kit';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { invalidateCatalogueCache } from '#lib/server/catalogue';
import { productInputSchema } from '#lib/validation/schemas';

export const POST: RequestHandler = async ({ request, locals }) => {
	requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = productInputSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid product data' },
			{ status: 400 }
		);
	}

	const db = getAdminDb();
	const now = Date.now();
	const docId = parsed.data.slug;
	const existing = await db.collection('products').doc(docId).get();
	if (existing.exists) {
		return json({ error: 'A product with this slug already exists.' }, { status: 409 });
	}

	const product = {
		id: docId,
		...parsed.data,
		createdAt: now,
		updatedAt: now
	};

	await db.collection('products').doc(docId).set(product);
	invalidateCatalogueCache();
	invalidateAdminDataCache('products');
	return json({ product }, { status: 201 });
};

