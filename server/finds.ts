import Anthropic from '@anthropic-ai/sdk';
import { StylistNotConfigured } from './stylist';

/**
 * Live finds: Claude searches the web for new pieces that suit the person's style and
 * fill gaps in their wardrobe, then reports them through a strict tool so we get clean JSON
 * (structured outputs can't be combined with web-search citations).
 */

const SHAPES = ['tee', 'shirt', 'blouse', 'knit', 'cardigan', 'hoodie', 'jacket', 'blazer', 'coat', 'jeans', 'trousers', 'shorts', 'skirt', 'dress', 'jumpsuit', 'sneakers', 'boots', 'dressShoes', 'heels', 'flats', 'sandals', 'bag', 'cap', 'beanie', 'scarf', 'belt'] as const;
const STYLES = ['casual', 'smart', 'formal', 'sporty', 'street'] as const;

export interface FindsRequest {
  styleName?: string;
  keywords?: string[];
  palette?: string[];
  /** Short descriptions of what they own, e.g. "Indigo straight jeans (bottom)". */
  wardrobe: string[];
  /** What to hunt for: gaps and "worth looking for" ideas. */
  wants?: string[];
  maxPrice?: number;
  currency?: string;
  /** Country or region to shop in, e.g. "US", "UK", "Turkey". */
  region?: string;
  /** URLs already shown to the user; don't repeat them. */
  seen?: string[];
  count?: number;
}

export interface Find {
  name: string;
  store: string;
  url: string;
  imageUrl?: string;
  price: number | null;
  currency: string;
  shape: (typeof SHAPES)[number];
  color: string;
  styles: (typeof STYLES)[number][];
  why: string;
}

const REPORT_TOOL: Anthropic.Beta.BetaTool = {
  name: 'report_finds',
  description: 'Report the clothing finds you selected. Call this exactly once, at the end, with every find.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['finds'],
    properties: {
      finds: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'store', 'url', 'imageUrl', 'price', 'currency', 'shape', 'color', 'styles', 'why'],
          properties: {
            name: { type: 'string', description: 'Product name as the store lists it, shortened if long' },
            store: { type: 'string', description: 'Retailer or brand name' },
            url: { type: 'string', description: 'Direct https link to the product page you saw' },
            imageUrl: { type: 'string', description: 'Direct https link to a product photo if you saw one, else empty string' },
            price: { type: ['number', 'null'], description: 'Current price as a number, or null if unknown' },
            currency: { type: 'string', description: 'ISO currency code, e.g. USD' },
            shape: { type: 'string', enum: [...SHAPES], description: 'Closest garment type' },
            color: { type: 'string', description: 'Main color as a hex code like #2f4060' },
            styles: { type: 'array', items: { type: 'string', enum: [...STYLES] } },
            why: { type: 'string', description: 'One sentence on why it suits this person and what it pairs with in their wardrobe' },
          },
        },
      },
    },
  },
};

const SYSTEM = `You are Hanger's personal shopper. You search the live web for clothing that suits one person and report the best finds.

How to work:
- Search current retailer listings (brand sites and established stores). Prefer pages that show a price and are in stock.
- Pick pieces that match their style and palette, multiply outfits with what they already own, and fill the gaps they listed. Avoid near-duplicates of what they own.
- Only report products whose actual product page you saw in your results. Never invent URLs or prices.
- Vary the finds across categories and stores.
- When you are done, call report_finds once with all finds. Do not write a long answer in text.`;

function isHttps(u: unknown): u is string {
  if (typeof u !== 'string') return false;
  try {
    return new URL(u).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Best-effort product photo from the page's Open Graph tags. */
async function ogImage(url: string): Promise<string | undefined> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HangerBot/1.0)', Accept: 'text/html' },
      signal: AbortSignal.timeout(5000),
      redirect: 'follow',
    });
    if (!res.ok) return undefined;
    const html = (await res.text()).slice(0, 300_000);
    const m =
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i.exec(html) ??
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
    if (!m) return undefined;
    const img = new URL(m[1].replace(/&amp;/g, '&'), url).href;
    return isHttps(img) ? img : undefined;
  } catch {
    return undefined;
  }
}

export async function runFinds(req: FindsRequest, apiKey = process.env.ANTHROPIC_API_KEY): Promise<{ finds: Find[] }> {
  if (!apiKey) throw new StylistNotConfigured('ANTHROPIC_API_KEY is not set on the server');
  const client = new Anthropic({ apiKey });
  const count = Math.min(Math.max(req.count ?? 6, 1), 10);
  const seen = new Set((req.seen ?? []).slice(-300));

  const brief = [
    `Find ${count} new clothing pieces for this person.`,
    req.styleName && `Their style: ${req.styleName}${req.keywords?.length ? ` (${req.keywords.join(', ')})` : ''}.`,
    req.palette?.length && `Colors they wear most: ${req.palette.join(', ')}.`,
    req.wants?.length && `Worth looking for: ${req.wants.join('; ')}.`,
    req.maxPrice && `Budget: at most ${req.maxPrice} ${req.currency ?? 'USD'} per piece.`,
    req.region && `They shop in: ${req.region}. Prefer stores that ship there and prices in local currency.`,
    `What they already own:\n${req.wardrobe.slice(0, 80).map((w) => `- ${w}`).join('\n')}`,
    seen.size ? `Already shown to them (do not repeat):\n${[...seen].slice(-60).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: brief }];
  let reported: unknown;

  for (let turn = 0; turn < 6 && !reported; turn++) {
    const res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: SYSTEM,
      tools: [
        { type: 'web_search_20260209', name: 'web_search', max_uses: 8 },
        { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 6 },
        REPORT_TOOL,
      ],
      tool_choice: { type: 'auto' },
      messages,
    });
    if (res.stop_reason === 'refusal') throw new Error('The shopper declined this request.');

    const call = res.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use' && b.name === 'report_finds');
    if (call) {
      reported = call.input;
      break;
    }
    messages.push({ role: 'assistant', content: res.content });
    // pause_turn: resend as-is and the server continues its search loop.
    if (res.stop_reason !== 'pause_turn') messages.push({ role: 'user', content: 'Now call report_finds with the finds you selected.' });
  }

  const raw = ((reported as { finds?: Find[] } | undefined)?.finds ?? []).filter(
    (f) => isHttps(f.url) && !seen.has(f.url) && SHAPES.includes(f.shape) && /^#[0-9a-f]{6}$/i.test(f.color),
  );
  const unique = [...new Map(raw.map((f) => [f.url, f])).values()].slice(0, count);

  const finds = await Promise.all(
    unique.map(async (f) => ({
      ...f,
      styles: f.styles.filter((s) => STYLES.includes(s)),
      imageUrl: isHttps(f.imageUrl) ? f.imageUrl : await ogImage(f.url),
    })),
  );
  return { finds };
}
