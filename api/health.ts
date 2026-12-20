import type { IncomingMessage, ServerResponse } from 'node:http';
import { affiliateConfigured } from '../server/affiliate.js';

/** Tells the app which features this backend has keys for. */
export default function handler(_req: IncomingMessage, res: ServerResponse) {
  const ai = !!process.env.ANTHROPIC_API_KEY;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ stylist: ai, finds: ai, describe: ai, tryon: !!process.env.FASHN_API_KEY, shopLinks: true, affiliate: affiliateConfigured() }));
}
