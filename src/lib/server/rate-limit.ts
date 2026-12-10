interface RateBucket {
	timestamps: number[];
}

const buckets = new Map<string, RateBucket>();

// Periodically prune expired buckets to keep memory bounded
setInterval(() => {
	const cutoff = Date.now() - 15 * 60 * 1000;
	for (const [key, bucket] of buckets.entries()) {
		if (bucket.timestamps.length === 0 || bucket.timestamps[bucket.timestamps.length - 1] < cutoff) {
			buckets.delete(key);
		}
	}
}, 5 * 60 * 1000).unref?.();

export interface RateLimitResult {
	allowed: boolean;
	remaining: number;
	retryAfterSeconds: number;
}

export function checkRateLimit(
	key: string,
	limit = 20,
	windowMs = 60_000
): RateLimitResult {
	const now = Date.now();
	const windowStart = now - windowMs;
	const bucket = buckets.get(key) ?? { timestamps: [] };

	bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);

	if (bucket.timestamps.length >= limit) {
		const oldest = bucket.timestamps[0] ?? now;
		const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
		buckets.set(key, bucket);
		return {
			allowed: false,
			remaining: 0,
			retryAfterSeconds
		};
	}

	bucket.timestamps.push(now);
	buckets.set(key, bucket);

	return {
		allowed: true,
		remaining: Math.max(0, limit - bucket.timestamps.length),
		retryAfterSeconds: 0
	};
}

function isTrustedProxyAddress(ip: string): boolean {
	const cleaned = ip.replace(/^::ffff:/, '');
	return (
		cleaned === '127.0.0.1' ||
		cleaned === '::1' ||
		cleaned.startsWith('10.') ||
		cleaned.startsWith('192.168.') ||
		/^172\.(1[6-9]|2\d|3[0-1])\./.test(cleaned) ||
		/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(cleaned)
	);
}

export function getRateLimitIp(request: Request, getClientAddress: () => string): string {
	const baseIp = getClientAddress();
	const cfIp = request.headers.get('cf-connecting-ip')?.trim();
	if (cfIp) return `${baseIp}:${cfIp}`;
	const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
	if (forwarded && isTrustedProxyAddress(baseIp)) {
		return `${baseIp}:${forwarded}`;
	}
	return baseIp;
}

