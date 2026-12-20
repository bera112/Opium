import type { IncomingMessage, ServerResponse } from 'node:http';
import { AiNotConfigured, requestToken } from './claude.js';
import { TryOnNotConfigured } from './tryon.js';

type Req = IncomingMessage & { body?: unknown };

async function readBody(req: Req): Promise<unknown> {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 8 * 1024 * 1024) throw new Error('Request too large');
    chunks.push(c as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

/** Origins allowed to call the API: the iOS app, local dev, and ALLOWED_ORIGINS (comma-separated). */
function allowedOrigin(origin: string): string {
  const extra = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  if (!extra.length) return '*';
  const ok = ['capacitor://localhost', 'ionic://localhost', 'http://localhost:5173', ...extra];
  return ok.includes(origin) ? origin : 'null';
}

function clientIp(req: Req): string {
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return fwd || req.socket?.remoteAddress || 'unknown';
}

/** Best-effort rate limit per IP (per server instance): RATE_LIMIT requests per 10 minutes, default 40. */
const hits = new Map<string, number[]>();
function withinLimit(ip: string): boolean {
  const max = Number(process.env.RATE_LIMIT ?? 40);
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  if (recent.length >= max) return false;
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return true;
}

/**
 * Wraps a JSON handler for Vercel functions and the Vite dev server, with CORS for the
 * iOS app (capacitor://localhost), an optional app key and a per-IP rate limit.
 */
export function jsonHandler<I, O>(fn: (input: I) => Promise<O>) {
  return async (req: Req, res: ServerResponse) => {
    const origin = String(req.headers.origin ?? '');
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin(origin));
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Hanger-Key');
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
    // Optional shared key the app sends; keeps casual scripts off your API bill.
    if (process.env.APP_KEY && req.headers['x-hanger-key'] !== process.env.APP_KEY) return send(res, 401, { error: 'Unauthorized' });
    if (!withinLimit(clientIp(req))) return send(res, 429, { error: 'Too many requests. Try again in a few minutes.' });
    try {
      const input = (await readBody(req)) as I;
      // On Vercel each request carries a short-lived token that opens AI Gateway.
      const token = req.headers['x-vercel-oidc-token'];
      send(res, 200, await requestToken.run(typeof token === 'string' ? token : undefined, () => fn(input)));
    } catch (e) {
      if (e instanceof AiNotConfigured || e instanceof TryOnNotConfigured) return send(res, 503, { error: e.message, code: 'not_configured' });
      // AI Gateway out of free credit (or not enabled): the app quietly answers on the device instead.
      const status = (e as { status?: number }).status;
      if (status === 401 || status === 402 || status === 403) {
        console.error(e);
        return send(res, 503, { error: 'The AI is resting for now.', code: 'not_configured' });
      }
      console.error(e);
      send(res, 500, { error: e instanceof Error ? e.message : 'Something went wrong' });
    }
  };
}
