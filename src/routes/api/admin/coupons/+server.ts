import { json, type RequestHandler } from '@sveltejs/kit';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { couponInputSchema } from '#lib/validation/schemas';

export const POST: RequestHandler = async ({ request, locals }) => {
	requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = couponInputSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid coupon data' },
			{ status: 400 }
		);
	}

	const db = getAdminDb();
	const id = parsed.data.code;
	const ref = db.collection('coupons').doc(id);
	await ref.set({
		id,
		...parsed.data,
		createdAt: Date.now()
	});

	return json({ coupon: { id, ...parsed.data } }, { status: 201 });
};

export const PATCH: RequestHandler = async ({ request, locals }) => {
	requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	if (!body?.id || typeof body.active !== 'boolean') {
		return json({ error: 'Invalid coupon toggle request' }, { status: 400 });
	}

	const db = getAdminDb();
	await db.collection('coupons').doc(String(body.id)).update({ active: body.active });
	return json({ ok: true });
};

export const DELETE: RequestHandler = async ({ request, locals }) => {
	requireAdmin(locals);
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	if (!body?.id) {
		return json({ error: 'Missing coupon id' }, { status: 400 });
	}

	const db = getAdminDb();
	await db.collection('coupons').doc(String(body.id)).delete();
	return json({ ok: true });
};

