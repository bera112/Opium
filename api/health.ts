import type { IncomingMessage, ServerResponse } from 'node:http';

/** Tells the app which AI features this backend has keys for. */
export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ stylist: !!process.env.ANTHROPIC_API_KEY, finds: !!process.env.ANTHROPIC_API_KEY, describe: !!process.env.ANTHROPIC_API_KEY, tryon: !!process.env.FASHN_API_KEY }));
}
