import fs from 'node:fs';
import dns from 'node:dns';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';

dns.setDefaultResultOrder('ipv4first');

// Load .env locally if present; cloud hosts (Render, Railway, Cloud Run) inject process.env directly
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
	process.loadEnvFile(envPath);
}

// Read reverse-proxy protocol/host headers cleanly on Render, Railway, Cloud Run, etc.
process.env.PROTOCOL_HEADER ??= 'x-forwarded-proto';
process.env.HOST_HEADER ??= 'x-forwarded-host';

const { handler } = await import('./build/handler.js');

const host = process.env.HOST || '0.0.0.0';
const port = Number(process.env.PORT || 3000);

const server = http.createServer((req, res) => {
	if (!req.headers['x-forwarded-proto']) {
		req.headers['x-forwarded-proto'] = req.socket?.encrypted ? 'https' : 'http';
	}

	return handler(req, res, () => {
		res.statusCode = 404;
		res.end();
	});
});

server.listen(port, host, () => {
	console.log(`Luckies Mini Cookie Bites server listening on http://${host}:${port}`);

	// Pre-warm homepage & Firestore catalogue cache right at boot
	http
		.get(`http://127.0.0.1:${port}/`, (res) => {
			res.resume();
		})
		.on('error', () => {});
});

function shutdown() {
	server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
