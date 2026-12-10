import type { RequestHandler } from './$types';
import { PUBLIC_SITE_URL } from '$app/env/public';

export const GET: RequestHandler = async ({ url }) => {
	const baseUrl = (PUBLIC_SITE_URL || url.origin).replace(/\/$/, '');

	const body = `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${baseUrl}/sitemap.xml
`;

	return new Response(body, {
		headers: {
			'Content-Type': 'text/plain',
			'Cache-Control': 'max-age=0, s-maxage=3600'
		}
	});
};

