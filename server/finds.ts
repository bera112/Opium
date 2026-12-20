import Anthropic from '@anthropic-ai/sdk';
import { claude, direct } from './claude.js';
import { goPath } from './affiliate.js';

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
  /** Search mode: find exactly this, e.g. "black leather loafers". */
  query?: string;
  /** Lens mode: a photo or screenshot (data URL) of a piece to find online. */
  photo?: string;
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
  /** For photo searches: the exact product, or a close look-alike. */
  match?: 'exact' | 'similar';
  /** Signed shopping link (/api/go...), the commission version of url. */
  buy?: string;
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
          required: ['name', 'store', 'url', 'imageUrl', 'price', 'currency', 'shape', 'color', 'styles', 'why', 'match'],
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
            match: { type: 'string', enum: ['exact', 'similar'], description: 'exact if this is the very product asked for or shown in the photo, else similar' },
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
- For imageUrl, give the store's own product photo (the main image on the product page), never a stock or lifestyle photo from another site.
- When you are done, call report_finds once with all finds. Do not write a long answer in text.`;

const SEARCH_SYSTEM = `You are Hanger's shopping search. The person tells you what they want to buy, or shows a photo or screenshot of a piece. You search the live web for it and report real products.

How to work:
- With a photo: first work out exactly what it is (brand, product name, color, material, details such as buttons, collar, sole). If a logo, label, caption or store name is visible, search for that exact product first. Then add close look-alikes from other stores, ideally cheaper ones.
- With text: find products that match the words closely. Respect any color, material, budget or brand they mention.
- Search current retailer listings (brand sites and established stores) that show a price and are in stock.
- Only report products whose actual product page you saw. Never invent URLs or prices.
- For imageUrl, give the store's own product photo (the main image on the product page), never a stock or lifestyle photo from another site.
- Mark match "exact" only when you are confident it is the very product; otherwise "similar".
- In "why", say in one plain sentence how it matches what they asked for and what it goes with in their closet.
- When you are done, call report_finds once with all finds. Do not write a long answer in text.`;

const DATA_URL = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/;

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
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html) ??
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i.exec(html) ??
      /"@type"\s*:\s*"Product"[\s\S]{0,4000}?"image"\s*:\s*\[?\s*"([^"]+)"/i.exec(html);
    if (!m) return undefined;
    const img = new URL(m[1].replace(/&amp;/g, '&'), url).href;
    return isHttps(img) ? img : undefined;
  } catch {
    return undefined;
  }
}

/** True if the URL answers with an image. */
async function isImage(u: unknown): Promise<boolean> {
  if (!isHttps(u)) return false;
  try {
    const res = await fetch(u, { method: 'HEAD', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HangerBot/1.0)' }, signal: AbortSignal.timeout(4000), redirect: 'follow' });
    return res.ok && (res.headers.get('content-type') ?? '').startsWith('image/');
  } catch {
    return false;
  }
}

export async function runFinds(req: FindsRequest, apiKey = process.env.ANTHROPIC_API_KEY): Promise<{ finds: Find[] }> {
  const c = claude(apiKey);
  const { effort, ...extra } = direct(c, 'medium');
  const count = Math.min(Math.max(req.count ?? 6, 1), 10);
  const seen = new Set((req.seen ?? []).slice(-300));
  const photo = req.photo ? DATA_URL.exec(req.photo) : null;
  if (req.photo && !photo) throw new Error('Send the photo as a data URL.');
  const query = req.query?.trim().slice(0, 200);
  const searching = !!(photo || query);

  const searchBrief = [
    photo
      ? `Find this piece online: the exact product if you can, plus close look-alikes. ${count} results in total.${query ? ` They added: "${query}".` : ''}`
      : `Find ${count} products for this search: "${query}".`,
    req.maxPrice && `Budget: at most ${req.maxPrice} ${req.currency ?? 'USD'} per piece.`,
    req.region && `They shop in: ${req.region}. Prefer stores that ship there and prices in local currency.`,
    req.wardrobe.length ? `For the "why" field, what they already own:\n${req.wardrobe.slice(0, 60).map((w) => `- ${w}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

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

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: photo
        ? [
            { type: 'image', source: { type: 'base64', media_type: photo[1] as 'image/jpeg', data: photo[2] } },
            { type: 'text', text: searchBrief },
          ]
        : searching
          ? searchBrief
          : brief,
    },
  ];
  let reported: unknown;

  for (let turn = 0; turn < 6 && !reported; turn++) {
    const res = await c.client.beta.messages.create({
      model: c.model,
      max_tokens: 16000,
      ...extra,
      ...(effort ? { output_config: { effort } } : {}),
      system: searching ? SEARCH_SYSTEM : SYSTEM,
      // Through the gateway each search is billed, so search less and skip page fetches.
      tools: c.gateway
        ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }, REPORT_TOOL]
        : [{ type: 'web_search_20260209', name: 'web_search', max_uses: photo ? 10 : 8 }, { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 8 }, REPORT_TOOL],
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

  // The store's own photo: read it from the product page itself, so it is the real product
  // shot and not something the model guessed. Fall back to the reported URL if it is an image.
  const finds = await Promise.all(
    unique.map(async (f) => ({
      ...f,
      match: f.match === 'exact' ? ('exact' as const) : ('similar' as const),
      styles: f.styles.filter((s) => STYLES.includes(s)),
      imageUrl: (await ogImage(f.url)) ?? ((await isImage(f.imageUrl)) ? f.imageUrl : undefined),
      buy: goPath(f.url),
    })),
  );
  // Exact matches first.
  finds.sort((a, b) => (a.match === b.match ? 0 : a.match === 'exact' ? -1 : 1));
  return { finds };
}
