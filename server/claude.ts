import Anthropic from '@anthropic-ai/sdk';
import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Where Hanger's server gets Claude from.
 *
 * - With ANTHROPIC_API_KEY set: straight from Anthropic, on the strongest model.
 * - Without it, on Vercel: through Vercel AI Gateway, signed in with the deployment's own
 *   OIDC token (no key to create or paste), on a small fast model to keep costs near zero.
 */

/** The OIDC token Vercel sends with each request, kept for the length of that request. */
export const requestToken = new AsyncLocalStorage<string | undefined>();

export class AiNotConfigured extends Error {}

export interface Claude {
  client: Anthropic;
  model: string;
  /** Through Vercel AI Gateway: no beta features, cheaper settings. */
  gateway: boolean;
}

export const GATEWAY_MODEL = process.env.HANGER_MODEL || 'anthropic/claude-haiku-5.5';

function gatewayToken(): string | undefined {
  return requestToken.getStore() || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || undefined;
}

/** True when the server can reach Claude one way or the other. */
export function aiAvailable(token?: string): boolean {
  return !!(process.env.ANTHROPIC_API_KEY || token || gatewayToken());
}

export function claude(apiKey = process.env.ANTHROPIC_API_KEY): Claude {
  if (apiKey) return { client: new Anthropic({ apiKey }), model: 'claude-opus-5-5', gateway: false };
  const token = gatewayToken();
  if (!token) throw new AiNotConfigured('No AI connection on the server');
  return {
    client: new Anthropic({
      apiKey: token,
      baseURL: 'https://ai-gateway.vercel.sh',
      // The gateway speaks the plain Messages API: drop the SDK's beta marker.
      fetch: (url: string | URL | Request, init?: RequestInit) => fetch(typeof url === 'string' ? url.replace('?beta=true', '') : url instanceof URL ? url.href.replace('?beta=true', '') : url, init),
    }),
    model: GATEWAY_MODEL,
    gateway: true,
  };
}

/** Settings only the direct Anthropic API takes. */
export function direct(c: Claude, effort: 'low' | 'medium') {
  return c.gateway ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const, effort };
}

let checked: { ok: boolean; at: number } | undefined;

/**
 * Whether AI really answers, not just whether a token exists: Vercel hands out tokens before
 * AI Gateway is switched on for the account. Asks for a one-word reply at most every 10 minutes.
 */
export async function aiWorks(token?: string, now = Date.now()): Promise<boolean> {
  if (process.env.ANTHROPIC_API_KEY) return true;
  if (!aiAvailable(token)) return false;
  if (checked && now - checked.at < 600_000) return checked.ok;
  let ok = false;
  try {
    const c = requestToken.run(token, () => claude());
    await c.client.messages.create({ model: c.model, max_tokens: 16, messages: [{ role: 'user', content: 'Say ok' }] }, { timeout: 8000, maxRetries: 0 });
    ok = true;
  } catch (e) {
    console.warn('AI Gateway is not answering', (e as { status?: number }).status ?? e);
  }
  checked = { ok, at: now };
  return ok;
}
