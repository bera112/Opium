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

export default defineConfig({
  plugins: [react(), devApi()],
  base: './',
  worker: { format: 'es' },
});
