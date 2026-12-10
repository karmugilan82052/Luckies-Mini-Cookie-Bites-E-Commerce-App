import { json, type RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async () => {
	return json({
		ok: true,
		service: 'luckies-mini-cookie-bites',
		timestamp: Date.now()
	});
};
