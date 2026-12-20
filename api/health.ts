import type { IncomingMessage, ServerResponse } from 'node:http';
import { affiliateConfigured } from '../server/affiliate.js';
import { aiAvailable } from '../server/claude.js';

/** Tells the app which features this backend has keys for. */
export default function handler(req: IncomingMessage, res: ServerResponse) {
  const token = req.headers['x-vercel-oidc-token'];
  // A key, or Vercel AI Gateway through the deployment's own sign-in.
  const ai = aiAvailable(typeof token === 'string' ? token : undefined);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ stylist: ai, finds: ai, describe: ai, tryon: !!process.env.FASHN_API_KEY, shopLinks: true, affiliate: affiliateConfigured() }));
}
