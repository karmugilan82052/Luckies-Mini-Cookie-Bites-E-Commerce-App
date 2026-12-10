import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireAdmin } from '#lib/server/auth';
import { invalidateCatalogueCache } from '#lib/server/catalogue';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { safeMediaUrlSchema, storeSettingsSchema } from '#lib/validation/schemas';

const safeHrefSchema = z
	.string()
	.trim()
	.max(150)
	.refine((val) => (val.startsWith('/') && !val.startsWith('//')) || /^https?:\/\//i.test(val), {
		message: 'Use a relative /path or https:// URL'
	});

const bannerSchema = z.object({
	title: z.string().trim().min(1).max(120),
	subtitle: z.string().trim().max(240).optional().default(''),
	ctaLabel: z.string().trim().max(50).optional().default('Shop Now'),
	ctaHref: safeHrefSchema.optional().default('/shop'),
	imageUrl: safeMediaUrlSchema,
	active: z.boolean().optional().default(true),
	sortOrder: z.number().int().min(0).max(100).optional().default(0)
});

export const POST: RequestHandler = async ({ request, locals, getClientAddress }) => {
	const adminUser = requireAdmin(locals);
	const rl = checkRateLimit(
		`admin-marketing:${adminUser.uid}:${getRateLimitIp(request, getClientAddress)}`,
		30,
		60_000
	);
	if (!rl.allowed) {
		return json({ error: 'Too many requests' }, { status: 429 });
	}
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Firebase Admin not configured.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const db = getAdminDb();

	if (body?.kind === 'settings') {
		const parsed = storeSettingsSchema.safeParse(body.data);
		if (!parsed.success) {
			return json(
				{ error: parsed.error.issues[0]?.message || 'Invalid store settings' },
				{ status: 400 }
			);
		}
		await db.collection('settings').doc('store').set(parsed.data, { merge: true });
		invalidateCatalogueCache();
		return json({ ok: true });
	}

	if (body?.kind === 'banner') {
		const parsed = bannerSchema.safeParse(body.data);
		if (!parsed.success) {
			return json(
				{ error: parsed.error.issues[0]?.message || 'Invalid banner data' },
				{ status: 400 }
			);
		}
		const ref = db.collection('banners').doc();
		await ref.set({ id: ref.id, ...parsed.data });
		invalidateCatalogueCache();
		return json({ banner: { id: ref.id, ...parsed.data } }, { status: 201 });
	}

	if (body?.kind === 'delete-banner' && body.id) {
		await db.collection('banners').doc(String(body.id)).delete();
		invalidateCatalogueCache();
		return json({ ok: true });
	}

	return json({ error: 'Unsupported marketing action' }, { status: 400 });
};

