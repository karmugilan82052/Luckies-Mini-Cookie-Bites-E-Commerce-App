import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

const POLICY_TYPES = ['privacy', 'terms', 'shipping', 'refund'] as const;

export const load: PageServerLoad = async ({ params }) => {
	if (!POLICY_TYPES.includes(params.type as (typeof POLICY_TYPES)[number])) {
		throw error(404, 'Policy page not found');
	}

	return {
		type: params.type as (typeof POLICY_TYPES)[number]
	};
};

