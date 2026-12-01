import type { IncomingMessage, ServerResponse } from 'node:http';
import { StylistNotConfigured } from './stylist';
import { TryOnNotConfigured } from './tryon';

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

/**
 * Wraps a JSON handler for Vercel functions and the Vite dev server.
 * CORS is open so the iOS app (capacitor://localhost) can call a deployed backend.
 */
export function jsonHandler<I, O>(fn: (input: I) => Promise<O>) {
  return async (req: Req, res: ServerResponse) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
    try {
      send(res, 200, await fn((await readBody(req)) as I));
    } catch (e) {
      if (e instanceof StylistNotConfigured || e instanceof TryOnNotConfigured) return send(res, 503, { error: e.message, code: 'not_configured' });
      console.error(e);
      send(res, 500, { error: e instanceof Error ? e.message : 'Something went wrong' });
    }
  };
}
