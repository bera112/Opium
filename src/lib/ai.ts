import type { FindsSettings, Item, SavedOutfit, StyleProfile } from '../types';
import { SHAPES } from '../types';
import { colorName } from './colors';
import { capability, dataUrlToBlob, IS_ARTIFACT } from './platform';
import { ConsentDeclined, requireAiConsent } from './consent';

/**
 * Base URL of the backend (the /api functions). Empty = same origin (web / dev server).
 * The iOS app is served from capacitor://localhost, so build it with VITE_API_BASE set
 * to your deployed backend, e.g. https://hanger.vercel.app
 */
export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

export class NotConfigured extends Error {}

/** A store photo through Hanger's image relay, or undefined where there is no server. */
export function relayed(url: string): string | undefined {
  if (IS_ARTIFACT || !/^https:\/\//.test(url) || url.startsWith('https://images.unsplash.com/')) return undefined;
  return `${API_BASE}/api/img?u=${encodeURIComponent(url)}`;
}
export { ConsentDeclined };

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (import.meta.env.VITE_APP_KEY) headers['X-Hanger-Key'] = import.meta.env.VITE_APP_KEY as string;
    res = await fetch(`${API_BASE}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    throw new NotConfigured('Could not reach the Hanger server.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 503 && data.code === 'not_configured') throw new NotConfigured(data.error);
  if (res.status === 404) throw new NotConfigured('No AI server is running for this app.');
  if (res.status === 429) throw new Error('You’re going a bit fast. Try again in a few minutes.');
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export interface Capabilities {
  stylist: boolean;
  /** Read a clothing photo and fill the add-item form. */
  describe?: boolean;
  finds: boolean;
  tryon: boolean;
}

export async function getCapabilities(): Promise<Capabilities> {
  if (IS_ARTIFACT) {
    // Inside an artifact the stylist asks Claude directly; web search and try-on need the server.
    const sample = await capability<SampleFn>('sample');
    const images = !!(await sample?.limits().catch(() => null))?.images;
    return { stylist: !!sample, describe: !!sample && images, finds: false, tryon: false };
  }
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) return { stylist: false, finds: false, tryon: false };
    return await res.json();
  } catch {
    return { stylist: false, finds: false, tryon: false };
  }
}

const compact = (i: Item) => ({
  id: i.id,
  name: i.name,
  type: SHAPES[i.shape].label,
  category: i.category,
  color: i.color,
  colorName: colorName(i.color),
  styles: i.styles,
  seasons: i.seasons,
  price: i.price,
  store: i.store,
});

export async function askStylist(args: {
  wardrobe: Item[];
  catalog: Item[];
  wishlist: Item[];
  saved: SavedOutfit[];
  note?: string;
  inspiration?: string[];
}): Promise<StyleProfile> {
  await requireAiConsent();
  const payload = {
    wardrobe: args.wardrobe.map(compact),
    catalog: args.catalog.map(compact),
    wishlist: args.wishlist.map((i) => i.id),
    savedOutfits: args.saved.map((o) => o.itemIds),
    note: args.note?.trim() || undefined,
    inspiration: args.inspiration,
  };
  const result = IS_ARTIFACT ? await artifactStylist(payload) : await post<StyleResult>('/api/stylist', payload);
  return { ...cleanProfile(result, payload.catalog, payload.wardrobe), source: 'ai', createdAt: Date.now() };
}

type StyleResult = Omit<StyleProfile, 'source' | 'createdAt'>;

/** Keep only ids that exist and well-formed colors, whatever came back. */
function cleanProfile(r: StyleResult, catalog: { id: string }[], wardrobe: { id: string }[]): StyleResult {
  const cat = new Set(catalog.map((i) => i.id));
  const known = new Set([...cat, ...wardrobe.map((i) => i.id)]);
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return {
    styleName: String(r.styleName ?? 'Your style'),
    summary: String(r.summary ?? ''),
    keywords: arr<string>(r.keywords).map(String).slice(0, 6),
    palette: arr<{ name: string; hex: string }>(r.palette).filter((p) => /^#[0-9a-f]{6}$/i.test(String(p?.hex))).slice(0, 6),
    recommendations: arr<{ itemId: string; reason: string }>(r.recommendations).filter((x) => cat.has(String(x?.itemId))),
    outfits: arr<{ title: string; itemIds: string[]; why: string }>(r.outfits)
      .map((o) => ({ title: String(o.title ?? ''), why: String(o.why ?? ''), itemIds: arr<string>(o.itemIds).filter((id) => known.has(id)) }))
      .filter((o) => o.itemIds.length >= 2),
    lookFor: arr<{ name: string; why: string }>(r.lookFor).map((l) => ({ name: String(l.name ?? ''), why: String(l.why ?? '') })).filter((l) => l.name),
    tips: arr<string>(r.tips).map(String).slice(0, 4),
  };
}

interface SampleFn {
  json: (input: string, opts?: Record<string, unknown>) => Promise<unknown>;
  limits: () => Promise<{ images?: { maxCount: number } }>;
}

const STYLIST_BRIEF = `You are Hanger's personal stylist. Study this person's wardrobe, saved outfits, wishlist and any inspiration photos, describe their style, and recommend what to buy next from the catalog.
Principles: recommend pieces that multiply outfits with what they own and fit their style; avoid near-duplicates; at most one considered stretch piece. Every outfit needs a top and bottom (or a dress) plus shoes; outerwear and one accessory optional; never two items of one category. Use only ids from the data; recommendations must be catalog ids. Write warmly and concretely, naming their actual pieces, and keep every text field short.

Reply with only one JSON object of this shape:
{"styleName": "2-4 words", "summary": "2-3 sentences, second person", "keywords": ["4-6 words"], "palette": [{"name": "Navy", "hex": "#22304f"}], "recommendations": [{"itemId": "catalog id", "reason": "one sentence"}], "outfits": [{"title": "short", "itemIds": ["ids"], "why": "one sentence"}], "lookFor": [{"name": "a shopping search", "why": "one sentence"}], "tips": ["2-3 short tips"]}
Give 5-8 recommendations, 3-4 outfits, 2-4 lookFor items (pieces NOT in the catalog).`;

async function artifactStylist(payload: { inspiration?: string[]; note?: string } & Record<string, unknown>): Promise<StyleResult> {
  const sample = await capability<SampleFn>('sample');
  if (!sample) throw new NotConfigured('Claude isn’t available in this view.');
  const { inspiration, note, ...data } = payload;
  let images: Blob[] = [];
  if (inspiration?.length) {
    const lim = await sample.limits().catch(() => null);
    if (lim?.images) images = inspiration.slice(0, lim.images.maxCount).map(dataUrlToBlob);
  }
  const prompt = [
    STYLIST_BRIEF,
    images.length ? `The ${images.length} attached image(s) are looks the person loves.` : '',
    note ? `What they told me: "${note.slice(0, 500)}"` : '',
    `Their data as JSON:\n${JSON.stringify(data)}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  try {
    return (await sample.json(prompt, { modelTier: 'default', ...(images.length ? { images } : {}) })) as StyleResult;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'not_granted' || code === 'sampling_disabled' || code === 'capability_disabled') throw new NotConfigured('This page isn’t allowed to use Claude.');
    if (code === 'rate_limited') throw new Error('Claude is busy or your usage limit was reached. Try again in a little while.');
    if (code === 'invalid_json') throw new Error('The stylist’s answer came back garbled. Try again.');
    throw new Error((e as { message?: string }).message ?? 'The stylist couldn’t finish. Try again.');
  }
}

export async function aiTryOn(personImage: string, garments: { image: string; category: 'tops' | 'bottoms' | 'one-pieces' }[]) {
  await requireAiConsent();
  return post<{ image: string }>('/api/tryon', { personImage, garments });
}

// ---------- Live finds ----------

interface RawFind {
  name: string;
  store: string;
  url: string;
  imageUrl?: string;
  price: number | null;
  currency: string;
  shape: Item['shape'];
  color: string;
  styles: Item['styles'];
  why: string;
  match?: 'exact' | 'similar';
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Asks the server's web shopper for new pieces and turns them into regular items. */
export async function fetchFinds(args: {
  wardrobe: Item[];
  style?: StyleProfile;
  settings: FindsSettings;
  seen: string[];
  count?: number;
}): Promise<Item[]> {
  await requireAiConsent();
  const { wardrobe, style, settings } = args;
  const res = await post<{ finds: RawFind[] }>('/api/finds', {
    styleName: style?.styleName,
    keywords: style?.keywords,
    palette: style?.palette.map((p) => p.name),
    wants: style?.lookFor.map((l) => l.name),
    wardrobe: wardrobe.map((i) => `${i.name} (${SHAPES[i.shape].label.toLowerCase()})`),
    maxPrice: settings.maxPrice,
    currency: settings.currency,
    region: settings.region,
    seen: args.seen,
    count: args.count ?? 6,
  });
  return toItems(res.finds, settings.currency);
}

function toItems(finds: RawFind[], currency: string): Item[] {
  const now = Date.now();
  return finds.map((f) => ({
    id: `web-${hash(f.url)}`,
    name: f.name,
    shape: f.shape,
    category: SHAPES[f.shape].category,
    color: f.color,
    styles: f.styles.length ? f.styles : ['casual'],
    seasons: [],
    store: f.store,
    price: f.price ?? undefined,
    currency: f.currency || currency,
    url: f.url,
    image: f.imageUrl,
    why: f.why,
    match: f.match,
    foundAt: now,
    addedAt: now,
  }));
}

/**
 * Search stores for something specific: words ("black leather loafers"), a photo or
 * screenshot of a piece (like a visual search), or both. Results carry the store's own photo.
 */
export async function searchStores(args: { query?: string; photo?: string; wardrobe: Item[]; settings: FindsSettings }): Promise<Item[]> {
  await requireAiConsent();
  const res = await post<{ finds: RawFind[] }>('/api/finds', {
    query: args.query?.trim() || undefined,
    photo: args.photo,
    wardrobe: args.wardrobe.map((i) => `${i.name} (${SHAPES[i.shape].label.toLowerCase()})`),
    maxPrice: args.settings.maxPrice,
    currency: args.settings.currency,
    region: args.settings.region,
    count: 8,
  });
  return toItems(res.finds, args.settings.currency);
}

// ---------- Snap & auto-fill ----------

export interface GarmentGuess {
  isClothing: boolean;
  shape: Item['shape'];
  name: string;
  color: string;
  styles: Item['styles'];
  seasons: Item['seasons'];
  brand: string;
}

const DESCRIBE_PROMPT = `Catalogue the main clothing item in the attached photo for a wardrobe app.
Reply with only one JSON object: {"isClothing": true, "shape": one of ${JSON.stringify(Object.keys(SHAPES))}, "name": "short shop-style name like Navy wool overcoat", "color": "#hex of its main color", "styles": subset of ["casual","smart","formal","sporty","street"], "seasons": subset of ["spring","summer","fall","winter"], "brand": "brand only if a logo or label is clearly visible, else empty string"}.
If the photo shows no clothing, set "isClothing" to false.`;

/** Reads a clothing photo (data URL) and guesses the form fields. */
export async function describeGarment(image: string): Promise<GarmentGuess> {
  await requireAiConsent();
  let raw: Partial<GarmentGuess>;
  if (IS_ARTIFACT) {
    const sample = await capability<SampleFn>('sample');
    if (!sample) throw new NotConfigured('Claude isn’t available in this view.');
    const lim = await sample.limits().catch(() => null);
    if (!lim?.images) throw new NotConfigured('This view can’t send photos to Claude.');
    raw = (await sample.json(DESCRIBE_PROMPT, { modelTier: 'quick', images: [dataUrlToBlob(image)] })) as Partial<GarmentGuess>;
  } else {
    raw = await post<GarmentGuess>('/api/describe', { image });
  }
  const shape = raw.shape && raw.shape in SHAPES ? raw.shape : 'tee';
  const okStyles = ['casual', 'smart', 'formal', 'sporty', 'street'];
  const okSeasons = ['spring', 'summer', 'fall', 'winter'];
  return {
    isClothing: raw.isClothing !== false,
    shape,
    name: String(raw.name ?? '').slice(0, 80),
    color: /^#[0-9a-f]{6}$/i.test(String(raw.color)) ? String(raw.color) : '',
    styles: (Array.isArray(raw.styles) ? raw.styles : []).filter((s) => okStyles.includes(s)) as Item['styles'],
    seasons: (Array.isArray(raw.seasons) ? raw.seasons : []).filter((s) => okSeasons.includes(s)) as Item['seasons'],
    brand: String(raw.brand ?? '').slice(0, 40),
  };
}

// ---------- Ask the stylist (chat) ----------

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  outfits?: { title: string; itemIds: string[] }[];
  picks?: { itemId: string; reason: string }[];
}

const CHAT_RULES = `You are Hanger's personal stylist, chatting with someone about their own clothes.
Answer what they ask using the wardrobe below. When they ask what to wear, give complete outfits from their wardrobe ids: a top and bottom (or a dress) plus shoes, outerwear and one accessory optional, never two of a category. Suggest catalog pieces only when buying is relevant, by catalog id. If something can't be done with what they own, say so and suggest what would help. Keep replies short and concrete.
Reply with only one JSON object: {"reply": "1-4 short sentences", "outfits": [{"title": "short", "itemIds": ["wardrobe ids"]}], "picks": [{"itemId": "catalog id", "reason": "one sentence"}]}. Use empty arrays when there is nothing to show.`;

export async function askChat(args: { wardrobe: Item[]; catalog: Item[]; styleName?: string; history: ChatTurn[] }): Promise<ChatTurn> {
  await requireAiConsent();
  const wardrobe = args.wardrobe.map(compact);
  const catalog = args.catalog.map(compact);
  const messages = args.history.slice(-12).map((t) => ({ role: t.role, content: t.content }));
  let raw: { reply?: unknown; outfits?: unknown; picks?: unknown };
  if (IS_ARTIFACT) {
    const sample = await capability<SampleFn & { json: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown> }>('sample');
    if (!sample) throw new NotConfigured('Claude isn’t available in this view.');
    const context = `${CHAT_RULES}\n\nTheir data:\n${JSON.stringify({ style: args.styleName, wardrobe, catalog })}`;
    try {
      raw = (await sample.json([{ role: 'user', content: context }, ...messages], { modelTier: 'default', cache: false })) as typeof raw;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'not_granted' || code === 'sampling_disabled') throw new NotConfigured('This page isn’t allowed to use Claude.');
      if (code === 'rate_limited') throw new Error('Claude is busy or your usage limit was reached. Try again in a little while.');
      throw new Error('The stylist couldn’t answer that. Try again.');
    }
  } else {
    raw = await post('/api/chat', { wardrobe, catalog, styleName: args.styleName, messages });
  }
  const own = new Set(wardrobe.map((i) => i.id));
  const cat = new Set(catalog.map((i) => i.id));
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return {
    role: 'assistant',
    content: String(raw.reply ?? '').trim() || 'Here’s what I’d do.',
    outfits: arr<{ title?: unknown; itemIds?: unknown }>(raw.outfits)
      .map((o) => ({ title: String(o.title ?? ''), itemIds: arr<string>(o.itemIds).filter((id) => own.has(id)) }))
      .filter((o) => o.itemIds.length >= 2)
      .slice(0, 3),
    picks: arr<{ itemId?: unknown; reason?: unknown }>(raw.picks)
      .map((p) => ({ itemId: String(p.itemId ?? ''), reason: String(p.reason ?? '') }))
      .filter((p) => cat.has(p.itemId))
      .slice(0, 3),
  };
}
