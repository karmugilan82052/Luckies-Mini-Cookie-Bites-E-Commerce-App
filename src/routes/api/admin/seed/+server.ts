import { json, type RequestHandler } from '@sveltejs/kit';
import { isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateAdminDataCache } from '#lib/server/admin-data';
import { seedInitialCatalogueToFirestore } from '#lib/server/catalogue';

export const POST: RequestHandler = async ({ locals }) => {
	requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const result = await seedInitialCatalogueToFirestore();
	invalidateAdminDataCache();
	return json({ ok: true, ...result });
};

