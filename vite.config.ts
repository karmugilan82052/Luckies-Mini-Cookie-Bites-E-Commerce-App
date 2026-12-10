import fs from 'node:fs';
import path from 'node:path';
import nodeAdapter from '@sveltejs/adapter-node';
import vercelAdapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * Rewrites `import { A, B } from '@lucide/svelte'` into direct per-icon imports
 * (`@lucide/svelte/icons/...`) so Vite dev never compiles or downloads the 9.4 MB
 * full-library barrel bundle.
 */
function lucideIconDirectImports(): Plugin {
	const iconSlugMap = new Map<string, string>();
	const distRoot = path.resolve(process.cwd(), 'node_modules/@lucide/svelte/dist');
	const indexFiles = [
		path.join(distRoot, 'icons/index.js'),
		path.join(distRoot, 'aliases/aliases.js'),
		path.join(distRoot, 'aliases/prefixed.js'),
		path.join(distRoot, 'aliases/suffixed.js')
	];

	for (const file of indexFiles) {
		if (!fs.existsSync(file)) continue;
		const src = fs.readFileSync(file, 'utf8');
		const re = /default\s+as\s+(\w+)\s*\}\s*from\s*['"][^'"]*\/([a-z0-9-]+)\.(?:svelte|js)['"]/g;
		let match: RegExpExecArray | null;
		while ((match = re.exec(src)) !== null) {
			if (!iconSlugMap.has(match[1])) {
				iconSlugMap.set(match[1], match[2]);
			}
		}
	}

	return {
		name: 'lucide-icon-direct-imports',
		enforce: 'pre',
		transform(code, id) {
			if (!id.includes('src') || id.includes('node_modules') || !code.includes('@lucide/svelte')) {
				return null;
			}

			const importRegex = /import\s*\{([^{}]*?)\}\s*from\s*['"]@lucide\/svelte['"]\s*;?/g;
			let changed = false;

			const nextCode = code.replace(importRegex, (fullMatch, specifiersRaw: string) => {
				const specs = specifiersRaw
					.split(',')
					.map((s) => s.trim())
					.filter(Boolean);

				const directImports: string[] = [];
				const remaining: string[] = [];

				for (const spec of specs) {
					if (spec.startsWith('type ')) {
						remaining.push(spec);
						continue;
					}
					const asMatch = spec.match(/^(\w+)\s+as\s+(\w+)$/);
					const importedName = asMatch ? asMatch[1] : spec;
					const localName = asMatch ? asMatch[2] : spec;
					const slug = iconSlugMap.get(importedName);

					if (slug) {
						directImports.push(`import ${localName} from '@lucide/svelte/icons/${slug}';`);
					} else {
						remaining.push(spec);
					}
				}

				if (directImports.length === 0) return fullMatch;
				changed = true;
				if (remaining.length > 0) {
					directImports.push(`import { ${remaining.join(', ')} } from '@lucide/svelte';`);
				}
				return directImports.join('\n');
			});

			return changed ? { code: nextCode, map: null } : null;
		}
	};
}

export default defineConfig({
	plugins: [
		lucideIconDirectImports(),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: process.env.VERCEL ? vercelAdapter({ runtime: 'nodejs24.x' }) : nodeAdapter()
		})
	],
	server: {
		host: true,
		allowedHosts: [
			'.trycloudflare.com',
			'.lhr.life',
			'.pinggy.link',
			'.pinggy-free.link',
			'.serveo.net',
			'.serveousercontent.com',
			'.loca.lt'
		]
	},
	ssr: {
		external: [
			'firebase-admin',
			'firebase-admin/app',
			'firebase-admin/auth',
			'firebase-admin/firestore',
			'firebase-admin/storage',
			'razorpay',
			'pdf-lib'
		]
	},
	optimizeDeps: {
		exclude: ['@lucide/svelte'],
		include: [
			'zod',
			'firebase/app',
			'firebase/auth',
			'firebase/firestore',
			'firebase/storage'
		]
	}
});
