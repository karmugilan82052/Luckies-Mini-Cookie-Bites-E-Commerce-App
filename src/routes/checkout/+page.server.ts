import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getAdminDb, isFirebaseAdminConfigured } from '#lib/firebase/admin';
import { isRazorpayConfigured } from '#lib/server/razorpay';
import type { UserProfile } from '#lib/types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/account?next=%2Fcheckout');
	}

	const razorpayEnabled = isFirebaseAdminConfigured() && isRazorpayConfigured();

	if (!isFirebaseAdminConfigured()) {
		return { profile: null, razorpayEnabled };
	}

	const db = getAdminDb();
	const snap = await db.collection('users').doc(locals.user.uid).get();
	return {
		profile: snap.exists ? (snap.data() as UserProfile) : null,
		razorpayEnabled
	};
};
