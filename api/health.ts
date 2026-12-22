import type { IncomingMessage, ServerResponse } from 'node:http';
import { affiliateConfigured } from '../server/affiliate.js';
import { aiWorks } from '../server/claude.js';
import { usesGoogle } from '../server/google.js';

/** Tells the app which features this backend has keys for. */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const token = req.headers['x-vercel-oidc-token'];
  // A key, or Vercel AI Gateway through the deployment's own sign-in.
  const google = usesGoogle();
  const ai = google || (await aiWorks(typeof token === 'string' ? token : undefined));
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=600');
  res.end(JSON.stringify({ stylist: ai, finds: ai && !google, describe: ai, provider: google ? 'google' : 'anthropic', tryon: !!process.env.FASHN_API_KEY, shopLinks: true, affiliate: affiliateConfigured() }));
}
