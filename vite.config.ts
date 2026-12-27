import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Serves the /api functions during `npm run dev`, so the AI stylist and try-on work
 * locally with keys from .env.local (ANTHROPIC_API_KEY, FASHN_API_KEY).
 * In production the same files run as Vercel functions.
 */
function devApi(): Plugin {
  return {
    name: 'opium-dev-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const k of ['ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'FASHN_API_KEY', 'FASHN_MODEL']) if (env[k] && !process.env[k]) process.env[k] = env[k];
      server.middlewares.use(async (req, res, next) => {
        const m = /^\/api\/(stylist|tryon|finds|describe|chat|health|img)\b/.exec(req.url ?? '');
        if (!m) return next();
        const mod = await server.ssrLoadModule(`/api/${m[1]}.ts`);
        await mod.default(req, res);
      });
    },
  };
}

/**
 * Your clothes live on your phone, so the website should open without a signal too. After each build this
 * writes sw.js, which keeps a copy of the app's own files. Only the website uses it (see lib/offline.ts).
 */
function offline(): Plugin {
  return {
    name: 'hanger-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => f.startsWith('assets/'));
      // The cut-out models are big: they're kept once they've been used, not up front.
      const first = files.filter((f) => /\.(js|css|woff2|webp)$/.test(f) && !/worker|latin-ext/.test(f));
      const source = readFileSync('scripts/sw.js', 'utf8')
        .replace('/*FIRST*/ []', JSON.stringify([...first, 'icon-192.png', 'manifest.webmanifest']))
        .replace('/*FILES*/ []', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), devApi(), ...(mode === 'artifact' ? [] : [offline()])],
  base: './',
  worker: { format: 'es' },
}));
