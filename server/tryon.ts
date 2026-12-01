/**
 * Photoreal virtual try-on through the FASHN API (https://docs.fashn.ai).
 * The key stays on the server (FASHN_API_KEY); the app only talks to /api/tryon.
 *
 * Request shape follows FASHN's v1.6 docs: POST /v1/run with
 * { model_name, inputs: { model_image, garment_image, category } }, then poll
 * GET /v1/status/{id}. Images may be https URLs or base64 data URLs.
 */
const BASE = 'https://api.fashn.ai/v1';
const MODEL = process.env.FASHN_MODEL ?? 'tryon-v1.6';

export type TryOnCategory = 'tops' | 'bottoms' | 'one-pieces' | 'auto';

export interface TryOnRequest {
  personImage: string;
  garments: { image: string; category: TryOnCategory }[];
}

export class TryOnNotConfigured extends Error {}

async function call(path: string, key: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Try-on service error ${res.status}: ${JSON.stringify(body.error ?? body).slice(0, 300)}`);
  return body;
}

function outputUrl(status: Record<string, unknown>): string | undefined {
  const out = status.output;
  if (typeof out === 'string') return out;
  if (Array.isArray(out) && typeof out[0] === 'string') return out[0];
  return undefined;
}

async function tryOnOne(key: string, modelImage: string, garmentImage: string, category: TryOnCategory): Promise<string> {
  const started = await call('/run', key, {
    method: 'POST',
    body: JSON.stringify({ model_name: MODEL, inputs: { model_image: modelImage, garment_image: garmentImage, category } }),
  });
  const id = started.id as string | undefined;
  if (!id) throw new Error('Try-on service did not return a job id.');
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000));
    const status = await call(`/status/${encodeURIComponent(id)}`, key);
    if (status.status === 'completed') {
      const url = outputUrl(status);
      if (!url) throw new Error('Try-on finished without an image.');
      return url;
    }
    if (status.status === 'failed' || status.status === 'canceled') {
      throw new Error(`Try-on failed: ${JSON.stringify(status.error ?? 'unknown error').slice(0, 300)}`);
    }
  }
  throw new Error('Try-on timed out.');
}

/** Applies garments one after another (e.g. top, then bottom) and returns the final image URL. */
export async function runTryOn(req: TryOnRequest, key = process.env.FASHN_API_KEY): Promise<{ image: string }> {
  if (!key) throw new TryOnNotConfigured('FASHN_API_KEY is not set on the server');
  if (!req.personImage || !req.garments?.length) throw new Error('Send a person photo and at least one garment.');
  let current = req.personImage;
  for (const g of req.garments.slice(0, 3)) current = await tryOnOne(key, current, g.image, g.category);
  return { image: current };
}
