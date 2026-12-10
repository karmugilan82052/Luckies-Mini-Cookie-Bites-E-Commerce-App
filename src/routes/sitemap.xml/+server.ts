import type { RequestHandler } from './$types';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { getActiveProducts } from '#lib/server/catalogue';

export const GET: RequestHandler = async ({ url }) => {
	const baseUrl = (PUBLIC_SITE_URL || url.origin).replace(/\/$/, '');
	const { products } = await getActiveProducts();

	const staticRoutes = [
		'',
		'/shop',
		'/gift-boxes',
		'/about',
		'/contact',
		'/faqs',
		'/policies/privacy',
		'/policies/terms',
		'/policies/shipping',
		'/policies/refund'
	];

	const urls = [
		...staticRoutes.map(
			(path) => `
	<url>
		<loc>${baseUrl}${path}</loc>
		<changefreq>weekly</changefreq>
		<priority>${path === '' ? '1.0' : '0.8'}</priority>
	</url>`
		),
		...products.map(
			(p) => `
	<url>
		<loc>${baseUrl}/product/${p.slug}</loc>
		<lastmod>${new Date(p.updatedAt || Date.now()).toISOString()}</lastmod>
		<changefreq>daily</changefreq>
		<priority>0.9</priority>
	</url>`
		)
	];

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}
</urlset>`;

	return new Response(xml, {
		headers: {
			'Content-Type': 'application/xml',
			'Cache-Control': 'max-age=0, s-maxage=3600'
		}
	});
};

