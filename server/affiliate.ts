import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Commission links. Every "Shop" button in the app goes through /api/go, which turns the
 * store link into an affiliate link with the IDs set on the server, so they never ship in the app:
 *
 *   SKIMLINKS_ID   e.g. 123456X1234567  - covers tens of thousands of stores with one ID
 *   SOVRN_KEY      Sovrn Commerce (VigLink) API key - the same idea, if you use Sovrn instead
 *   AMAZON_TAG     Amazon Associates tag, e.g. hanger-20 (links to Amazon get it directly)
 *   AMAZON_DOMAIN  amazon.com by default (amazon.co.uk, amazon.com.tr, ...)
 *
 * With none set, links go to the store unchanged. Links are signed (LINK_SECRET) so /api/go
 * can't be used as an open redirect to arbitrary sites.
 */

const secret = () => process.env.LINK_SECRET || process.env.ANTHROPIC_API_KEY || 'hanger-dev-secret';

export function sign(value: string): string {
  return createHmac('sha256', secret()).update(value).digest('base64url').slice(0, 22);
}

export function verify(value: string, sig: string): boolean {
  const want = Buffer.from(sign(value));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

export const affiliateConfigured = () => !!(process.env.SKIMLINKS_ID || process.env.SOVRN_KEY || process.env.AMAZON_TAG);

function isAmazon(host: string) {
  return /(^|\.)amazon\.(com|ca|co\.uk|de|fr|it|es|nl|se|pl|com\.tr|com\.au|co\.jp|in|com\.mx|com\.br|ae|sa)$/.test(host);
}

/** The commission version of a store link (or the link itself if no programme is set up). */
export function affiliate(url: string): string {
  const u = new URL(url);
  const tag = process.env.AMAZON_TAG;
  if (tag && isAmazon(u.hostname)) {
    u.searchParams.set('tag', tag);
    return u.href;
  }
  if (process.env.SKIMLINKS_ID) return `https://go.skimresources.com/?id=${encodeURIComponent(process.env.SKIMLINKS_ID)}&xs=1&url=${encodeURIComponent(url)}`;
  if (process.env.SOVRN_KEY) return `https://redirect.viglink.com?key=${encodeURIComponent(process.env.SOVRN_KEY)}&u=${encodeURIComponent(url)}`;
  return url;
}

/** A product search for "ideas" that aren't tied to one store. */
export function searchLink(q: string): string {
  const query = q.trim().slice(0, 120);
  if (process.env.AMAZON_TAG) {
    const domain = process.env.AMAZON_DOMAIN || 'amazon.com';
    return `https://www.${domain}/s?k=${encodeURIComponent(query)}&i=fashion&tag=${encodeURIComponent(process.env.AMAZON_TAG)}`;
  }
  return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(query)}`;
}

/** Path the app opens for a store find: /api/go?u=<url>&s=<signature>. */
export function goPath(url: string): string {
  return `/api/go?u=${encodeURIComponent(url)}&s=${sign(url)}`;
}
