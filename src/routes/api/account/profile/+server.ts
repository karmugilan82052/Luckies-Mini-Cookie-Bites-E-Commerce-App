import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { requireUser } from '#lib/server/auth';
import { checkRateLimit, getRateLimitIp } from '#lib/server/rate-limit';
import { addressInputSchema } from '#lib/validation/schemas';

const profileUpdateSchema = z.object({
	name: z.string().trim().min(2).max(120),
	phone: z
		.string()
		.trim()
		.regex(/^(\+91[\-\s]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number')
		.or(z.literal('')),
	addresses: z.array(addressInputSchema.extend({ id: z.string().min(1) })).max(10).optional()
});

export const PATCH: RequestHandler = async ({ request, locals, getClientAddress }) => {
	const user = requireUser(locals);
	const rl = checkRateLimit(
		`profile:${user.uid}:${getRateLimitIp(request, getClientAddress)}`,
		20,
		60_000
	);
	if (!rl.allowed) {
		return json({ error: 'Too many profile updates. Please wait a moment.' }, { status: 429 });
	}
	if (!isFirebaseAdminConfigured()) {
		return json({ error: 'Database is not configured.' }, { status: 503 });
	}

	const body = await request.json().catch(() => null);
	const parsed = profileUpdateSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid profile data' },
			{ status: 400 }
		);
	}

	const db = getAdminDb();
	const updatePayload: Record<string, unknown> = {
		name: parsed.data.name,
		phone: parsed.data.phone,
		updatedAt: Date.now()
	};

	if (parsed.data.addresses !== undefined) {
		updatePayload.addresses = parsed.data.addresses;
	}

	await db.collection('users').doc(user.uid).set(updatePayload, { merge: true });
	return json({ ok: true });
};

