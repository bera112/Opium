import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { claude, direct } from './claude.js';
import { askGoogle, usesGoogle } from './google.js';

/** Compact item description the client sends (no photos, to keep requests small). */
export interface StylistItem {
  id: string;
  name: string;
  type: string;
  category: string;
  color: string;
  colorName: string;
  styles: string[];
  seasons: string[];
  price?: number;
  store?: string;
}

export interface StylistRequest {
  wardrobe: StylistItem[];
  catalog: StylistItem[];
  wishlist: string[];
  savedOutfits: string[][];
  /** "I want to look more polished at work", "going to Lisbon in May"… */
  note?: string;
  /** Up to 4 inspiration photos (data URLs) of looks the user loves. */
  inspiration?: string[];
}

const StyleProfile = z.object({
  styleName: z.string().describe('2-4 word name for their style, e.g. "Relaxed smart-casual"'),
  summary: z.string().describe('2-3 sentences, second person, specific to their clothes'),
  keywords: z.array(z.string()).describe('4-6 short style keywords'),
  palette: z.array(z.object({ name: z.string(), hex: z.string() })).describe('4-6 colors that define or would suit their wardrobe'),
  recommendations: z
    .array(z.object({ itemId: z.string(), reason: z.string() }))
    .describe('5-8 catalog items to buy, best first; itemId MUST be a catalog id'),
  outfits: z
    .array(z.object({ title: z.string(), itemIds: z.array(z.string()), why: z.string() }))
    .describe('3-4 complete outfits using wardrobe ids, optionally plus one recommended catalog id each'),
  lookFor: z
    .array(z.object({ name: z.string(), why: z.string() }))
    .describe('2-4 pieces to look for that are NOT in the catalog, phrased as a shopping search'),
  tips: z.array(z.string()).describe('2-3 short styling tips'),
});
export type StyleProfileResult = z.infer<typeof StyleProfile>;

const SYSTEM = `You are Hanger's personal stylist. You study a person's wardrobe, the outfits they saved, their wishlist and any inspiration photos, then describe their style and recommend what to buy next.

Principles:
- Recommend pieces that multiply outfits with what they already own and fit their style; avoid near-duplicates of things they have.
- Respect the colors and styles they gravitate to, but you may suggest one considered stretch piece, and say so.
- Every outfit must be wearable: a top and a bottom (or a dress), plus shoes; outerwear and one accessory are optional. Never put two items of the same category in one outfit.
- Use only ids that appear in the data. Recommendations must be catalog ids, never wardrobe ids.
- Write warmly and concretely, naming their actual pieces. Keep every text field short.`;

const DATA_URL = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/;

export { AiNotConfigured as StylistNotConfigured } from './claude.js';

export async function runStylist(req: StylistRequest, apiKey = process.env.ANTHROPIC_API_KEY): Promise<StyleProfileResult> {
  const images: Anthropic.Beta.BetaImageBlockParam[] = [];
  for (const url of (req.inspiration ?? []).slice(0, 4)) {
    const m = DATA_URL.exec(url);
    if (m) images.push({ type: 'image', source: { type: 'base64', media_type: m[1] as 'image/jpeg', data: m[2] } });
  }

  const data = {
    wardrobe: req.wardrobe,
    savedOutfits: req.savedOutfits,
    wishlist: req.wishlist,
    catalog: req.catalog,
  };
  const text = [
    images.length ? `The ${images.length} image(s) above are looks the person loves.` : '',
    req.note ? `What they told me: "${req.note.slice(0, 500)}"` : '',
    'Here is their data as JSON:',
    JSON.stringify(data),
  ]
    .filter(Boolean)
    .join('\n\n');

  const out = usesGoogle()
    ? await askGoogle(StyleProfile, SYSTEM, [{ role: 'user', content: text, images: (req.inspiration ?? []).slice(0, 4).filter((u) => DATA_URL.test(u)) }])
    : await fromClaude(text, images, apiKey);

  // Never trust ids blindly: keep only ids that exist in the data we sent.
  const catalogIds = new Set(req.catalog.map((i) => i.id));
  const known = new Set([...catalogIds, ...req.wardrobe.map((i) => i.id)]);
  return {
    ...out,
    palette: out.palette.filter((p) => /^#[0-9a-f]{6}$/i.test(p.hex)).slice(0, 6),
    recommendations: out.recommendations.filter((r) => catalogIds.has(r.itemId)),
    outfits: out.outfits.map((o) => ({ ...o, itemIds: o.itemIds.filter((id) => known.has(id)) })).filter((o) => o.itemIds.length >= 2),
  };
}

async function fromClaude(text: string, images: Anthropic.Beta.BetaImageBlockParam[], apiKey?: string): Promise<StyleProfileResult> {
  const c = claude(apiKey);
  const { effort, ...extra } = direct(c, 'medium');
  const response = await c.client.beta.messages.parse({
    model: c.model,
    max_tokens: 16000,
    ...extra,
    output_config: { ...(effort ? { effort } : {}), format: zodOutputFormat(StyleProfile) },
    system: SYSTEM,
    messages: [{ role: 'user', content: [...images, { type: 'text', text }] }],
  });

  if (response.stop_reason === 'refusal') throw new Error('The stylist declined this request.');
  const out = response.parsed_output;
  if (!out) throw new Error(`The stylist returned no usable result (stop reason: ${response.stop_reason}).`);
  return out;
}
