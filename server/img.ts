import type { IncomingMessage, ServerResponse } from 'node:http';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Relays store product photos. Many shops block images shown on other sites, and the
 * try-on and cut-out tools need the pixels, which browsers only allow from the same origin.
 * Only https images, never private network addresses, at most 8 MB.
 */

const MAX = 8 * 1024 * 1024;

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === '::1' || v === '::' || /^f[cd]/.test(v) || /^fe[89a-f]/.test(v) || v.startsWith('ff')) return true;
    // An IPv4 address in IPv6 clothes, dotted or in hex: ::ffff:127.0.0.1 is also ::ffff:7f00:1.
    const dotted = /^(?:::ffff:|::|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    if (dotted) return isPrivateAddress(dotted[1]);
    const hex = /^(?:::ffff:(?:0:)?|::|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v);
    if (hex) {
      const [hi, lo] = [parseInt(hex[1], 16), parseInt(hex[2], 16)];
      return isPrivateAddress([hi >> 8, hi & 255, lo >> 8, lo & 255].join('.'));
    }
    return false;
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

async function safeUrl(raw: string): Promise<URL | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) return null;
  return u;
}

export async function imageRelay(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const fail = (code: number, msg: string) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'text/plain');
    res.end(msg);
  };
  if (req.method !== 'GET') return fail(405, 'Use GET');
  const raw = new URL(req.url ?? '', 'http://x').searchParams.get('u') ?? '';
  let url = await safeUrl(raw);
  if (!url) return fail(400, 'Not an allowed image address');

  // Follow redirects by hand so every hop is checked.
  let upstream: Response | null = null;
  for (let hop = 0; hop < 4 && url; hop++) {
    const from: URL = url;
    const get = () =>
      fetch(from, {
        redirect: 'manual',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HangerBot/1.0)', Accept: 'image/avif,image/webp,image/*' },
        signal: AbortSignal.timeout(6000),
      }).catch(() => null);
    upstream = await get();
    // Stores hiccup now and then: one more try, after a moment.
    if (!upstream || upstream.status >= 500 || upstream.status === 429) {
      await new Promise((r) => setTimeout(r, 400));
      upstream = await get();
    }
    if (!upstream) return fail(502, 'Could not load the image');
    if (upstream.status < 300 || upstream.status >= 400) break;
    const next = upstream.headers.get('location');
    url = next ? await safeUrl(new URL(next, url).href) : null;
    upstream = null;
  }
  if (!upstream || !upstream.ok) return fail(502, 'Could not load the image');
  const type = upstream.headers.get('content-type') ?? '';
  if (!/^image\/(jpeg|png|webp|gif|avif)/i.test(type)) return fail(415, 'Not an image');
  if (Number(upstream.headers.get('content-length') ?? 0) > MAX) return fail(413, 'Image too large');

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = upstream.body!.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX) return fail(413, 'Image too large');
    chunks.push(value);
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=604800');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.end(Buffer.concat(chunks));
}
