import type { IncomingMessage, ServerResponse } from 'node:http';
import { affiliate, searchLink, verify } from './affiliate.js';

/**
 * GET /api/go?u=<store url>&s=<signature>   -> the store page, as a commission link
 * GET /api/go?q=<what to look for>          -> a shopping search (Amazon with your tag, if set)
 */
export function goHandler(req: IncomingMessage, res: ServerResponse) {
  const params = new URL(req.url ?? '/', 'http://x').searchParams;
  const u = params.get('u');
  const q = params.get('q');
  let target: string | undefined;
  if (u) {
    try {
      const url = new URL(u);
      if (url.protocol === 'https:' && verify(u, params.get('s') ?? '')) target = affiliate(u);
    } catch {
      /* bad url */
    }
  } else if (q?.trim()) target = searchLink(q);

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (!target) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('This shopping link is not valid.');
  }
  res.statusCode = 302;
  res.setHeader('Location', target);
  res.end();
}
