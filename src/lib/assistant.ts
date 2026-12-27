import type { Item, SavedOutfit, Shape, Signal, Style } from '../types';
import { SHAPES } from '../types';
import { colorName, PALETTE } from './colors';
import { NotConfigured, post } from './ai';
import { requireAiConsent } from './consent';
import { currentSeason, dayKey, generateOutfits, matchStats, outfitKey, stillNeeds, warmth, type GenerateOptions, type ScoredOutfit } from './outfits';
import { capability, dataUrlToBlob, IS_ARTIFACT } from './platform';
import { learnTaste, recommend, wants, type RecPick } from './recommend';

/**
 * Hanger's assistant: one conversation that can see your whole closet, knows your taste
 * (from the on-device recommender) and can act: dress you, try things on, plan days,
 * log what you wore, save pieces, and search stores for you.
 *
 * With Claude available (the artifact, a server with ANTHROPIC_API_KEY, or Vercel AI Gateway) it answers
 * anything. Without it, a smaller on-device brain still handles the common asks.
 */

export type AssistantAction =
  | { type: 'tryOn'; label: string; itemIds: string[] }
  | { type: 'wear'; label: string; itemIds: string[] }
  | { type: 'plan'; label: string; day: string; itemIds: string[] }
  | { type: 'search'; label: string; query: string }
  | { type: 'addToCloset'; label: string }
  | { type: 'go'; label: string; to: 'closet' | 'outfits' | 'shop' | 'planner' | 'pack' | 'style' | 'finds'; pack?: { days?: number; occasions?: Style[] } };

export interface AssistantTurn {
  role: 'user' | 'assistant';
  content: string;
  /** Small preview of a photo you sent (kept with the conversation). */
  image?: string;
  outfits?: { title: string; itemIds: string[] }[];
  picks?: { itemId: string; reason: string }[];
  actions?: AssistantAction[];
  followUps?: string[];
  /** Store search results shown under this answer. */
  results?: Item[];
  source?: 'ai' | 'device';
  at?: number;
}

export interface AssistantContext {
  wardrobe: Item[];
  /** Everything you could buy: shop ideas, live finds, daily picks. */
  shop: Item[];
  wishlist: Item[];
  saved: SavedOutfit[];
  signals: Signal[];
  plans: Record<string, string[]>;
  wearLog: { day: string; itemIds: string[] }[];
  styleName?: string;
  lookup: (id: string) => Item | undefined;
  /** Store search is possible (server with web search). */
  canSearch: boolean;
  maxPrice?: number;
  /** Off when someone wants to buy less: no shopping picks anywhere. */
  shopNudges?: boolean;
}

/** Splits a streamed answer: the reply people read, then the cards as JSON. */
const MARK = '<<CARDS>>';

export const ASSISTANT_RULES = `You are Hanger, a personal AI stylist that lives in someone's clothing app. You can see their whole closet, what they wore lately, what they plan to wear, what they save, and a ranked list of pieces to buy that Hanger's recommender picked for their taste.

How to answer:
- Be plain and brief: one or two short sentences, like a good tailor. No greetings, compliments, filler or emojis. Name their actual pieces.
- When they ask what to wear, give complete outfits using only closet ids: a top and bottom (or a dress or jumpsuit), shoes, and optionally outerwear and one accessory. Never two pieces of one category. Skip pieces marked away (in the wash). Prefer pieces they haven't worn in a while and that suit the season.
- If buyLess is true, they want to buy less: never suggest buying; answer with what they own.
- When buying is relevant, recommend from the "shop" list by id, using its "why" when it fits. Never invent shop ids. At most 3.
- If they send a photo: say what the piece is, how it would work with their closet, and suggest outfits with it. If it is something they want to buy, add a "search" action to find it in stores. If it looks like their own piece, add an "addToCloset" action.
- Offer useful next steps as actions (buttons the person taps): "tryOn" (itemIds), "wear" (log as worn today, itemIds), "plan" (day YYYY-MM-DD, itemIds), "search" (query, words to search stores for${''}), "addToCloset", "go" (to: closet, outfits, shop, planner, pack, style or finds). Give each a short label like "Style it" or "Plan for Friday". 0-3 actions.

Format: first write your reply as plain text (no markdown, no JSON). Then, on a new line, write ${MARK} followed by one JSON object for the cards and buttons:
{"outfits": [{"title": "short", "itemIds": ["closet ids"]}], "picks": [{"itemId": "shop id", "reason": "one sentence"}], "actions": [{"type": "tryOn|wear|plan|search|addToCloset|go", "label": "...", "itemIds": [], "day": "", "query": "", "to": ""}]}
Use empty arrays when there is nothing to show.`;


/** The readable part of an answer that is still being written. */
export function replySoFar(text: string): string {
  const t = text.trimStart();
  if (t.startsWith('{')) return '';
  const cut = t.indexOf('<<');
  return (cut >= 0 ? t.slice(0, cut) : t).trim();
}

/** Turns a finished answer (reply, marker, JSON) into the shape clean() reads. */
export function parseAnswer(text: string): Record<string, unknown> {
  const t = text.trim();
  const at = t.indexOf(MARK);
  const json = (s: string): Record<string, unknown> => {
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a < 0 || b < a) return {};
    try {
      const v = JSON.parse(s.slice(a, b + 1));
      return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  if (at >= 0) return { ...json(t.slice(at + MARK.length)), reply: t.slice(0, at).trim() };
  if (t.startsWith('{')) return json(t);
  return { reply: t };
}

const daysAgo = (t?: number) => (t ? Math.round((Date.now() - t) / 86400000) : undefined);

/** The recommender's view, shared by the assistant and the For you strip. */
export function shopPicks(ctx: Pick<AssistantContext, 'wardrobe' | 'shop' | 'saved' | 'signals' | 'lookup' | 'maxPrice'>, limit = 24): RecPick[] {
  const taste = learnTaste(ctx.wardrobe, ctx.saved, ctx.signals, ctx.lookup);
  return recommend(ctx.shop, ctx.wardrobe, taste, { limit, maxPrice: ctx.maxPrice });
}

function contextFor(ctx: AssistantContext) {
  const taste = learnTaste(ctx.wardrobe, ctx.saved, ctx.signals, ctx.lookup);
  const picks = recommend(ctx.shop, ctx.wardrobe, taste, { limit: 24, maxPrice: ctx.maxPrice });
  const today = new Date();
  const next7 = Array.from({ length: 7 }, (_, n) => {
    const d = new Date(today);
    d.setDate(d.getDate() + n);
    return dayKey(d);
  });
  return {
    today: `${today.toLocaleDateString('en-US', { weekday: 'long' })} ${dayKey(today)}`,
    season: currentSeason(),
    style: ctx.styleName,
    taste: { styles: taste.topStyles, colors: taste.topColors, types: taste.topShapes.map((s) => SHAPES[s].label), worthHuntingFor: wants(ctx.wardrobe, taste) },
    closet: ctx.wardrobe.map((i) => ({
      id: i.id,
      name: i.name,
      type: SHAPES[i.shape].label,
      category: i.category,
      color: colorName(i.color),
      styles: i.styles,
      seasons: i.seasons,
      worn: i.worn ?? 0,
      lastWornDaysAgo: daysAgo(i.lastWorn),
      away: i.away || undefined,
    })),
    wornLately: ctx.wearLog.slice(0, 7).map((e) => ({ day: e.day, ids: e.itemIds })),
    planned: Object.fromEntries(next7.filter((d) => ctx.plans[d]?.length).map((d) => [d, ctx.plans[d]])),
    wishlist: ctx.wishlist.map((i) => i.name),
    buyLess: ctx.shopNudges === false || undefined,
    shop: (ctx.shopNudges === false ? [] : picks).map((p) => ({
      id: p.item.id,
      name: p.item.name,
      type: SHAPES[p.item.shape].label,
      color: colorName(p.item.color),
      store: p.item.store,
      price: p.item.price,
      newOutfits: p.outfits,
      why: p.reasons.join('; '),
    })),
    canSearchStores: ctx.canSearch,
  };
}

interface SampleFn {
  (input: unknown, opts?: Record<string, unknown>): Promise<{ text: string; truncated?: boolean }>;
  json: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown>;
  limits: () => Promise<{ images?: { maxCount: number } }>;
}

/**
 * Asks Claude. Inside an artifact the answer streams: onText gets the readable reply
 * as it is written, so the bubble fills in word by word.
 */
export async function askAssistant(ctx: AssistantContext, history: AssistantTurn[], photo?: string, onText?: (reply: string) => void, signal?: AbortSignal): Promise<AssistantTurn> {
  await requireAiConsent();
  const data = contextFor(ctx);
  const messages = history.slice(-12).map((t) => ({ role: t.role, content: t.content || (t.image ? '(sent a photo)' : '') }));
  while (messages.length && messages[0].role !== 'user') messages.shift();
  let raw: Record<string, unknown>;
  if (IS_ARTIFACT) {
    const sample = await capability<SampleFn>('sample');
    if (!sample) throw new NotConfigured('Claude isn’t available in this view.');
    const canSee = !!photo && !!(await sample.limits().catch(() => null))?.images;
    // Sampling has no system prompt: the brief and their data ride on the first question.
    const brief = `${ASSISTANT_RULES}\n\nTheir data:\n${JSON.stringify(data)}\n\nThe conversation starts now.`;
    const input = messages.map((m, n) => (n === 0 ? { ...m, content: `${brief}\n\n${m.content}` } : m));
    try {
      const res = await sample(input, {
        modelTier: 'default',
        cache: false,
        signal,
        onText: ({ text }: { text: string }) => onText?.(replySoFar(text)),
        ...(canSee ? { images: [dataUrlToBlob(photo!)] } : {}),
      });
      raw = parseAnswer(res.text);
    } catch (e) {
      const code = (e as { code?: string }).code;
      const partial = (e as { text?: string }).text;
      if (code === 'not_granted' || code === 'sampling_disabled' || code === 'capability_disabled') throw new NotConfigured('This page isn’t allowed to use Claude.');
      if (code === 'rate_limited') throw new Error('Claude is busy or your usage limit was reached. Try again in a little while.');
      if (signal?.aborted && partial) raw = parseAnswer(partial);
      else if (signal?.aborted) throw new Error('Stopped.');
      else throw new Error('I couldn’t answer that one. Try again.');
    }
  } else {
    raw = await post('/api/chat', { context: data, messages, photo });
  }
  return clean(raw, ctx);
}

/** Keep only real ids and well-formed actions, whatever the model sent. */
export function clean(raw: Record<string, unknown>, ctx: AssistantContext): AssistantTurn {
  const own = new Set(ctx.wardrobe.map((i) => i.id));
  const shop = new Set(ctx.shop.map((i) => i.id));
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const ids = (v: unknown) => arr<string>(v).map(String).filter((id) => own.has(id) || shop.has(id));
  const actions: AssistantAction[] = [];
  for (const a of arr<Record<string, unknown>>(raw.actions)) {
    const label = String(a.label ?? '').slice(0, 40);
    if (!label) continue;
    if (a.type === 'tryOn' || a.type === 'wear') {
      const itemIds = ids(a.itemIds).filter((id) => a.type === 'tryOn' || own.has(id));
      if (itemIds.length) actions.push({ type: a.type, label, itemIds });
    } else if (a.type === 'plan' && /^\d{4}-\d{2}-\d{2}$/.test(String(a.day))) {
      const itemIds = ids(a.itemIds).filter((id) => own.has(id));
      if (itemIds.length) actions.push({ type: 'plan', label, day: String(a.day), itemIds });
    } else if (a.type === 'search' && String(a.query ?? '').trim() && ctx.canSearch) {
      actions.push({ type: 'search', label, query: String(a.query).slice(0, 120) });
    } else if (a.type === 'addToCloset') actions.push({ type: 'addToCloset', label });
    else if (a.type === 'go' && ['closet', 'outfits', 'shop', 'planner', 'pack', 'style', 'finds'].includes(String(a.to))) {
      actions.push({ type: 'go', label, to: a.to as Extract<AssistantAction, { type: 'go' }>['to'] });
    }
  }
  return {
    role: 'assistant',
    content: String(raw.reply ?? '').trim() || 'Here’s what I’d do.',
    outfits: arr<{ title?: unknown; itemIds?: unknown }>(raw.outfits)
      .map((o) => ({ title: String(o.title ?? ''), itemIds: arr<string>(o.itemIds).filter((id) => own.has(id)) }))
      .filter((o) => o.itemIds.length >= 2)
      .slice(0, 3),
    picks: arr<{ itemId?: unknown; reason?: unknown }>(raw.picks)
      .map((p) => ({ itemId: String(p.itemId ?? ''), reason: String(p.reason ?? '') }))
      .filter((p) => ctx.shopNudges !== false && shop.has(p.itemId) && !own.has(p.itemId))
      .slice(0, 3),
    actions: actions.slice(0, 4),
    followUps: arr<string>(raw.followUps).map(String).filter(Boolean).slice(0, 3),
    source: 'ai',
    at: Date.now(),
  };
}

// ---------- On-device brain (no AI connection) ----------

const OCCASIONS: [RegExp, Style][] = [
  [/wedding|formal|interview|gala|funeral|black tie|ceremony|graduation/, 'formal'],
  [/work|office|meeting|presentation|smart|dinner|date|restaurant|party|brunch|business|client/, 'smart'],
  [/gym|run\b|running|sport|hike|workout|yoga|active/, 'sporty'],
  [/street|concert|festival|skate/, 'street'],
];

/** When the closet has nothing for an occasion, the next closest thing to try. */
const NEXT_BEST: Record<Style, Style[]> = { formal: ['smart'], smart: ['casual'], sporty: ['casual'], street: ['casual'], casual: [] };
const DRESSY: Record<Style, number> = { formal: 3, smart: 2, casual: 0, street: 0, sporty: -1 };
/** How dressed up one piece is. Something you'd also wear casually (jeans) counts for less. */
const dressy = (i: Item) => Math.max(...i.styles.map((x) => DRESSY[x]), 0) - (i.styles.some((x) => DRESSY[x] <= 0) ? 1 : 0);
const dressiness = (o: { items: Item[] }) => o.items.reduce((s, i) => s + dressy(i), 0) / o.items.length;

const weekdayIn = (q: string): string | undefined => {
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const d = new Date();
  if (/tomorrow/.test(q)) {
    d.setDate(d.getDate() + 1);
    return dayKey(d);
  }
  const n = names.findIndex((w) => q.includes(w));
  if (n < 0) return undefined;
  d.setDate(d.getDate() + ((n - d.getDay() + 7) % 7 || 7));
  return dayKey(d);
};

const NUM: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14 };

/** "three days", "4 nights", "a long weekend" → number of days. */
export function tripDays(q: string): number | undefined {
  const m = q.match(/\b(\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen)[\s-]*(day|night)s?\b/);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUM[m[1]];
    return Math.max(1, Math.min(14, m[2] === 'night' ? n + 1 : n));
  }
  if (/long weekend/.test(q)) return 3;
  if (/weekend/.test(q)) return 2;
  if (/two weeks|fortnight/.test(q)) return 14;
  if (/\bweek\b/.test(q)) return 7;
  return undefined;
}

/** A place name: "in Lisbon", "to New York". Uses the original capitalisation. */
function placeIn(question: string): string | undefined {
  const m = question.match(/\b(?:in|to)\s+([A-Z][\p{L}'-]+(?:\s+[A-Z][\p{L}'-]+)?)/u);
  return m?.[1];
}

/** "$30", "under 40", "budget of 50" → 30 / 40 / 50. */
export function budgetIn(q: string): number | undefined {
  const m = q.match(/(?:under|below|less than|budget(?: of| is)?|max(?:imum)?|up to|around|about)\s*[$£€]?\s*(\d{1,5})/) ?? q.match(/[$£€]\s*(\d{1,5})/);
  return m ? Number(m[1]) : undefined;
}

const BAD = /Mixes dressy|Little contrast|compete|Mixed seasons|is more for/;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

/** "The camel wool coat, cream knit and indigo jeans, with the chelsea boots. Tonal color story." */
export function describe(o: ScoredOutfit): string {
  const shoes = o.items.find((i) => i.category === 'shoes');
  const main = o.items.filter((i) => i.category !== 'shoes' && i.category !== 'accessory').map((i) => i.name.toLowerCase());
  const acc = o.items.find((i) => i.category === 'accessory');
  if (!shoes && acc) main.push(acc.name.toLowerCase());
  let text = `The ${list(main)}`;
  if (shoes) text += `, with the ${shoes.name.toLowerCase()}`;
  if (shoes && acc) text += ` and ${acc.name.toLowerCase()}`;
  const why = o.reasons.filter((r) => !BAD.test(r)).slice(0, 2);
  return `${text}.${why.length ? ` ${why.map((w, n) => (n ? lower(w) : w)).join(', ')}.` : ''}`;
}

/** What you'd leave at home for a wedding, if you own something else for that spot. */
const RELAXED = new Set<Shape>(['tee', 'hoodie', 'jeans', 'shorts', 'sneakers', 'cap', 'beanie']);
function dressedUp(pool: Item[]): Item[] {
  const has = new Set(pool.filter((i) => !RELAXED.has(i.shape)).map((i) => i.category));
  return pool.filter((i) => !RELAXED.has(i.shape) || (i.category !== 'accessory' && !has.has(i.category)));
}

/** The best few that also differ from each other: repeating a top counts most, shoes least. */
const REPEAT: Record<Item['category'], number> = { top: 0.14, dress: 0.2, bottom: 0.1, outerwear: 0.05, accessory: 0.08, shoes: 0.03 };
function varied(ranked: { o: ScoredOutfit; r: number }[], n: number, accessories = false): ScoredOutfit[] {
  const clothes = (o: ScoredOutfit) => outfitKey(o.items.filter((i) => i.category !== 'accessory'));
  let left = [...ranked].sort((a, b) => b.r - a.r).slice(0, 600);
  const out: ScoredOutfit[] = [];
  const used = new Map<string, number>();
  while (out.length < n && left.length) {
    const cost = (x: { o: ScoredOutfit; r: number }) => x.r - x.o.items.reduce((s, i) => s + (used.get(i.id) ?? 0) * REPEAT[i.category], 0);
    const next = left.reduce((a, b) => (cost(b) > cost(a) ? b : a));
    out.push(next.o);
    next.o.items.forEach((i) => used.set(i.id, (used.get(i.id) ?? 0) + 1));
    // The same clothes with a bag added isn't another option.
    left = left.filter((x) => x !== next && (accessories || clothes(x.o) !== clothes(next.o)));
  }
  return out;
}

/** Looks for an occasion, relaxing step by step (formal → smart → anything) so there is always an answer. */
function looksFor(all: Item[], occasion: Style | undefined, seed: number, w: Wish = NO_WISH, lock: Item[] = [], shown: string[][] = []): { looks: ScoredOutfit[]; relaxed?: Style | 'any' } {
  const season = currentSeason();
  const fancy = occasion === 'formal' || w.dress > 0;
  const pool = fancy ? dressedUp(all) : all;
  const recent = Date.now() - 3 * 86400000;
  const seen = new Set(shown.flat());
  const before = new Set(shown.map((ids) => [...ids].sort().join('|')));
  // Changing one piece: the rest already sets the style.
  const steps: (Style | 'any')[] = occasion && !w.swap ? [occasion, ...NEXT_BEST[occasion], 'any'] : ['any'];
  for (const step of steps) {
    const must = w.swap ?? (pool.some((i) => i.category === 'shoes') ? 'shoes' : undefined);
    const gen = (o: GenerateOptions) =>
      generateOutfits(pool, { occasion: step, lock, limit: Infinity, seed, diverse: false, ...o }).filter((x) => !must || x.items.some((i) => i.category === must));
    let found = gen({ season, nearSeason: fancy || w.warm !== 0 });
    if (!found.length) found = gen({});
    if (w.other) found = found.filter((o) => !before.has(o.key));
    if (w.than !== undefined) {
      const better = found.filter((o) => w.warm * (warmth(o.items) - w.than!) > 0);
      if (better.length) found = better;
    }
    if (w.dressThan !== undefined) {
      const better = found.filter((o) => w.dress * (dressiness(o) - w.dressThan!) > 0.01);
      if (better.length) found = better;
    }
    if (season === 'summer' && w.warm <= 0) {
      // A shirt can cross seasons; wool in July can't.
      const light = found.filter((o) => !o.items.some((i) => !lock.includes(i) && (i.shape === 'coat' || i.shape === 'knit') && !i.seasons.includes('summer') && i.seasons.length));
      if (light.length) found = light;
    }
    if (!found.length) continue;
    const ranked = found.map((o, n) => {
      let r = o.score + 0.06 * (1 - n / found.length);
      r -= 0.04 * o.items.filter((i) => (i.lastWorn ?? 0) > recent && i.category !== 'shoes' && i.category !== 'outerwear').length;
      if (w.warm) r += 0.08 * w.warm * warmth(o.items);
      if (w.dress) r += 0.2 * w.dress * dressiness(o);
      if (fancy) r += 0.25 * dressiness(o) + (o.items.some((i) => i.shape === 'shirt' || i.shape === 'blouse' || i.category === 'dress') ? 0.12 : 0);
      else if (occasion && step === 'any') r -= 0.2 * Math.abs(dressiness(o) - DRESSY[occasion]);
      if (w.other) r -= 0.12 * o.items.filter((i) => seen.has(i.id) && i.category !== 'shoes').length;
      return { o, r };
    });
    return { looks: varied(ranked, 3, w.swap === 'accessory'), relaxed: step === occasion || !occasion ? undefined : step };
  }
  return { looks: [] };
}

// ---------- "Warmer, but without the coat" ----------

/** What someone asked to change about an outfit. */
interface Wish {
  /** Pieces to leave out, with the word they used. */
  without: { word: string; hit: (i: Item) => boolean }[];
  /** 1 warmer, -1 cooler. */
  warm: number;
  /** The warmth to beat: what's left of the outfit they found too cold or too hot. */
  than?: number;
  /** The same for how dressed up it is. */
  dressThan?: number;
  /** 1 dressier, -1 more relaxed. */
  dress: number;
  /** Something else than what was shown. */
  other: boolean;
  /** Same outfit, but change this one piece. */
  swap?: Item['category'];
  /** Pieces that must be in it ("with my loafers"). */
  keep: Item[];
}
const NO_WISH: Wish = { without: [], warm: 0, dress: 0, other: false, keep: [] };

/** Everyday words for clothes. The first match wins, so the specific ones come first. */
const WORDS: [RegExp, string, (i: Item) => boolean][] = [
  [/\bt-?shirts?\b|\btees?\b/, 'tee', (i) => i.shape === 'tee'],
  [/\bdress shoes?\b|\bloafers?\b|\boxford shoes?\b/, 'loafers', (i) => i.shape === 'dressShoes'],
  [/\bsneakers?\b|\btrainers?\b/, 'sneakers', (i) => i.shape === 'sneakers'],
  [/\bboots?\b/, 'boots', (i) => i.shape === 'boots'],
  [/\bheels?\b/, 'heels', (i) => i.shape === 'heels'],
  [/\bflats\b/, 'flats', (i) => i.shape === 'flats'],
  [/\bsandals?\b/, 'sandals', (i) => i.shape === 'sandals'],
  [/\bshoes?\b|\bfootwear\b/, 'shoes', (i) => i.category === 'shoes'],
  [/\bjeans?\b/, 'jeans', (i) => i.shape === 'jeans'],
  [/\bshorts\b/, 'shorts', (i) => i.shape === 'shorts'],
  [/\bskirts?\b/, 'skirt', (i) => i.shape === 'skirt'],
  [/\bchinos?\b/, 'chinos', (i) => /chino/i.test(i.name)],
  [/\btrousers?\b|\bslacks\b/, 'trousers', (i) => i.shape === 'trousers'],
  [/\bpants\b|\bbottoms?\b/, 'bottoms', (i) => i.category === 'bottom'],
  [/\bcoats?\b/, 'coat', (i) => i.shape === 'coat'],
  [/\bblazers?\b/, 'blazer', (i) => i.shape === 'blazer'],
  [/\bjackets?\b/, 'jacket', (i) => i.shape === 'jacket'],
  [/\bouterwear\b|\blayers?\b/, 'layer', (i) => i.category === 'outerwear'],
  [/\bhoodies?\b/, 'hoodie', (i) => i.shape === 'hoodie'],
  [/\bcardigans?\b/, 'cardigan', (i) => i.shape === 'cardigan'],
  [/\bsweaters?\b|\bjumpers?\b|\bknits?\b/, 'sweater', (i) => i.shape === 'knit'],
  [/\bblouses?\b/, 'blouse', (i) => i.shape === 'blouse'],
  [/\bshirts?\b/, 'shirt', (i) => i.shape === 'shirt'],
  [/\btops?\b/, 'top', (i) => i.category === 'top'],
  [/\bjumpsuits?\b/, 'jumpsuit', (i) => i.shape === 'jumpsuit'],
  [/\bdress(es)?\b/, 'dress', (i) => i.shape === 'dress'],
  [/\bbeanies?\b/, 'beanie', (i) => i.shape === 'beanie'],
  [/\bcaps?\b/, 'cap', (i) => i.shape === 'cap'],
  [/\bhats?\b/, 'hat', (i) => i.shape === 'beanie' || i.shape === 'cap'],
  [/\bscarf|\bscarves/, 'scarf', (i) => i.shape === 'scarf'],
  [/\bbelts?\b/, 'belt', (i) => i.shape === 'belt'],
  [/\bbags?\b|\btote\b|\bpurse\b/, 'bag', (i) => i.shape === 'bag'],
  [/\baccessor/, 'accessory', (i) => i.category === 'accessory'],
];

/** "the black jeans" → the pieces meant. A full name wins, then color plus kind, then either alone. */
function meant(phrase: string, closet: Item[]): Wish['without'][number] | undefined {
  const full = [...closet].sort((a, b) => b.name.length - a.name.length).find((i) => phrase.includes(i.name.toLowerCase()));
  if (full) return { word: full.name.toLowerCase(), hit: (i) => i.id === full.id };
  const kind = WORDS.find(([re]) => re.test(phrase));
  const color = PALETTE.map((p) => p.name.toLowerCase()).sort((a, b) => b.length - a.length).find((c) => new RegExp(`\\b${c}\\b`).test(phrase.replace('gray', 'grey')));
  const inColor = (i: Item) => colorName(i.color).toLowerCase() === color || (!!color && i.name.toLowerCase().includes(color));
  if (kind && color) return { word: `${color} ${kind[1]}`, hit: (i) => kind[2](i) && inColor(i) };
  if (kind) return { word: kind[1], hit: kind[2] };
  if (color) return { word: color, hit: inColor };
  return undefined;
}

const LEAVE_OUT = /\b(?:without|no|not|minus|lose|drop|skip|except|hate|instead of|take off|remove|ditch|don.?t (?:like|want|have)(?: to wear)?)\s+((?:(?!\bbut\b|\bwith\b|\bsomething\b)[^.,;!?])+)/g;
/** These start a new question even when they also carry a wish ("what should I wear to work, no jeans"). */
const NEW_ASK = /\b(what|which) (should|can|could|do|shall|would|to|am|goes|have)\b|\bwear (to|for)\b|\bplan\b|\bpack(ing)?\b|\btrip\b|\bbuy\b|\bshop|\bcheap|\bways to wear\b|\bstyle my\b|\bbudget\b|\$\d|^(hi|hey|hello|thanks?)\b/;

export function wishIn(question: string, closet: Item[]): Wish & { any: boolean; rest: string } {
  const q = question.toLowerCase().replace(/’/g, "'");
  const without: Wish['without'] = [];
  const rest = q.replace(LEAVE_OUT, (all, phrase: string) => {
    // "Not sure which shoes" and "no idea what top" ask about a piece; they don't rule it out.
    if (/^(sure|idea|clue|certain)\b|\b(what|which|how|if|whether)\b/.test(phrase)) return all;
    const found = phrase.split(/\s+(?:or|and)\s+/).map((x) => meant(x, closet)).filter((x): x is Wish['without'][number] => !!x);
    without.push(...found);
    return found.length ? ' ' : all;
  });
  const cold = /\bwarmer\b|\bcozier\b|\bcosier\b|(not|isn't) (that )?warm|too cold|\bfreezing\b|(it's|its|be|really|so) cold\b|\bsomething warm\b/.test(rest);
  const hot = /\bcooler\b|\blighter\b|too (warm|hot|heavy)|(it's|its|be|really|so) hot\b/.test(rest);
  const up = /\bdressier\b|\bsmarter\b|\bfancier\b|\bnicer\b|more (formal|elegant|dressy|dressed)|too casual/.test(rest);
  const down = /\bcasual\b(?<!too casual)|more (relaxed|comfortable|comfy|chill)|too (formal|dressy|fancy|smart|much)|\bcomfier\b|less (formal|dressy|fancy)/.test(rest);
  const change = rest.match(/\b(?:different|other|another|new|change|swap|switch)(?: out)?(?: the| my)?\s+([a-z -]+)/);
  const slot = change && WORDS.find(([re]) => re.test(change[1]));
  const swap = slot ? closet.find(slot[2])?.category : undefined;
  const other = !swap && /\b(something|anything|someone|what) else\b|\banother\b|\bdifferent\b|\bother (options?|ideas?|looks?|outfits?)\b|\bmore (options|ideas|looks|outfits)\b|\bnot (this|that|these|those|it)\b|don't like|try again|^(again|next|more|nah|nope|no)[\s!.]*$/.test(rest);
  const withIt = rest.match(/\b(?:with|wear|style) (?:my|the|some|a )\s*([a-z' -]+)/);
  const named = [...closet].sort((a, b) => b.name.length - a.name.length).find((i) => rest.includes(i.name.toLowerCase()));
  const kept = named ?? (withIt && !swap ? closet.filter((i) => !i.away).find(meant(withIt[1], closet)?.hit ?? (() => false)) : undefined);
  const w: Wish = { without, warm: cold ? 1 : hot ? -1 : 0, dress: up ? 1 : down ? -1 : 0, other, swap, keep: kept ? [kept] : [] };
  return { ...w, rest, any: !!(without.length || w.warm || w.dress || other || swap || kept) };
}

/** The occasion asked about. "Work, but not too formal" is about work: how dressy it should be is a separate wish. */
const occasionIn = (q: string) => {
  const plain = q.toLowerCase().replace(/\b(?:too|less|more|very|so|that|not) (?:formal|smart|dressy|fancy|casual)\b/g, ' ');
  return OCCASIONS.find(([re]) => re.test(plain))?.[1];
};

const SMALL_TALK = /^(ok(ay)?|cool|nice|great|love it|perfect|yes|yeah|thanks?( you| u)?( so much| a lot)?|thx|ty|cheers)[\s!.]*$/;

/** The question a change refers to, plus everything asked to change since. */
function thread(question: string, history: AssistantTurn[], closet: Item[]) {
  const now = wishIn(question, closet);
  if (!now.any || NEW_ASK.test(question.toLowerCase())) return undefined;
  const wishes: Wish[] = [now];
  const shown: string[][] = [];
  let start: string | undefined;
  for (let n = history.length - 1; n >= 0; n--) {
    const t = history[n];
    if (t.role === 'assistant') {
      shown.push(...(t.outfits ?? []).map((o) => o.itemIds));
      continue;
    }
    if (SMALL_TALK.test(t.content.toLowerCase())) continue;
    const answered = history[n + 1]?.role === 'assistant' && !!history[n + 1].outfits?.length;
    const w = wishIn(t.content, closet);
    const change = w.any && !NEW_ASK.test(t.content.toLowerCase());
    // The talk moved on to something without outfits: there is nothing to change.
    if (!change && !answered) break;
    wishes.unshift(w);
    start = t.content;
    if (!change) break;
  }
  if (start === undefined || !shown.length) return undefined;
  const last = <K extends 'warm' | 'dress'>(k: K) => [...wishes].reverse().find((w) => w[k])?.[k] ?? 0;
  const without = wishes.flatMap((w) => w.without);
  // Asking for a piece brings it back, even if it was left out earlier.
  const left = without.filter((x) => now.without.includes(x) || !now.keep.some(x.hit));
  const keep = [...new Map(wishes.flatMap((w) => w.keep).map((i) => [i.category, i])).values()].filter((i) => !left.some((x) => x.hit(i)) && i.category !== now.swap);
  const latest = [...history].reverse().find((t) => t.outfits?.length)!.outfits![0].itemIds;
  return { start, now, latest, shown, wish: { without: left, warm: last('warm'), dress: last('dress'), other: now.other, swap: now.swap, keep } as Wish };
}

/** "Warmer, and no coat." */
function changed(w: Wish): string {
  const bits = [
    ...(w.warm ? [w.warm > 0 ? 'warmer' : 'lighter'] : []),
    ...(w.dress ? [w.dress > 0 ? 'dressier' : 'more relaxed'] : []),
    ...(w.other ? ['something different'] : []),
    ...(w.swap ? [`a different ${w.swap === 'outerwear' ? 'layer' : w.swap === 'shoes' ? 'pair of shoes' : w.swap}`] : []),
    ...(w.keep.length && !w.other ? [`with the ${w.keep[0].name.toLowerCase()}`] : []),
    ...(w.without.length ? [`no ${[...new Set(w.without.map((x) => x.word))].join(' or ')}`] : []),
  ];
  const text = list(bits);
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}. ` : '';
}

/** Two changes worth offering next: never one that was already made. */
const tweaks = (w: Wish = NO_WISH, occasion?: Style) => [
  ...(!w.warm ? [currentSeason() === 'summer' ? 'Something lighter' : 'Something warmer'] : !w.dress && occasion !== 'formal' ? ['Something dressier'] : []),
  'Something else',
];

/** Different outfits for the coming days, reusing the same pieces as little as the closet allows. */
function weekOf(pool: Item[], occasion: Style | undefined, seed: number, days: number, w: Wish = NO_WISH): ScoredOutfit[] {
  const season = currentSeason();
  const from = (o: GenerateOptions) => generateOutfits(pool, { limit: 240, seed, diverse: false, ...o });
  let left = from({ occasion: occasion ?? 'any', season });
  if (left.length < days) left = [...left, ...from({ season }), ...from({})];
  // Weak looks (a bare tee in December) only fill in when there aren't enough good ones.
  const most = Math.max(...left.map((o) => o.score));
  const good = left.filter((o) => o.score > most - 0.12);
  if (good.length >= days * 3) left = good;
  if (w.warm && left.length > days * 3) left = [...left].sort((a, b) => w.warm * (warmth(b.items) - warmth(a.items))).slice(0, Math.max(days * 3, Math.floor(left.length / 3)));
  const key = (o: ScoredOutfit) => o.items.map((i) => i.id).sort().join('|');
  const seen = new Set<string>();
  left = left.filter((o) => !seen.has(key(o)) && seen.add(key(o)));
  const used = new Map<string, number>();
  const week: ScoredOutfit[] = [];
  // Tops and bottoms are what people notice; shoes and coats can come back.
  const weight = (i: Item) => (i.category === 'top' || i.category === 'dress' ? 30 : i.category === 'bottom' ? 20 : 6);
  while (week.length < days && left.length) {
    const cost = (o: ScoredOutfit) => o.items.reduce((n, i) => n + (used.get(i.id) ?? 0) * weight(i), 0) - o.score - 0.05 * w.warm * warmth(o.items) - 0.2 * w.dress * dressiness(o);
    const next = left.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    week.push(next);
    next.items.forEach((i) => used.set(i.id, (used.get(i.id) ?? 0) + 1));
    left = left.filter((o) => o !== next);
  }
  return week;
}

/** Least-worn pieces first: never worn, then longest since worn. */
const leastWorn = (pool: Item[]) =>
  [...pool].filter((i) => i.category !== 'accessory').sort((a, b) => (a.worn ?? 0) - (b.worn ?? 0) || (a.lastWorn ?? 0) - (b.lastWorn ?? 0));

function rediscover(pool: Item[], n: number) {
  const out: { item: Item; look: ScoredOutfit }[] = [];
  for (const item of leastWorn(pool)) {
    if (out.length >= n) break;
    const look = generateOutfits(pool, { lock: [item], limit: 1, season: currentSeason() })[0] ?? generateOutfits(pool, { lock: [item], limit: 1 })[0];
    if (look) out.push({ item, look });
  }
  return out;
}

const canDress = (pool: Item[]) =>
  pool.some((i) => i.category === 'dress') || (pool.some((i) => i.category === 'top') && pool.some((i) => i.category === 'bottom'));

const isWeek = (q: string) => /week|plan/.test(q) && !/wear.*today/.test(q);

function weekAnswer(pool: Item[], occasion: Style | undefined, seed: number, base: AssistantTurn, lead = '', w: Wish = NO_WISH): AssistantTurn {
  const week = weekOf(pool, occasion, seed, 5, w);
  const days = week.map((_, n) => {
    const d = new Date();
    d.setDate(d.getDate() + n + 1);
    return dayKey(d);
  });
  const wd = (k: string, style: 'long' | 'short') => new Date(`${k}T12:00`).toLocaleDateString('en-US', { weekday: style });
  return {
    ...base,
    content:
      week.length > 1
        ? `${lead}A different outfit for each of the next ${week.length} days. Tap Plan to put one in your calendar.`
        : 'You have enough for one outfit so far. Add a few more pieces and I can fill the week.',
    outfits: week.map((o, n) => ({ title: wd(days[n], 'long'), itemIds: o.items.map((i) => i.id) })),
    actions: week.map((o, n) => ({ type: 'plan' as const, label: `Plan ${wd(days[n], 'short')}`, day: days[n], itemIds: o.items.map((i) => i.id) })),
  };
}

/** Answers "something warmer", "without the coat" or "different shoes" about the outfits already on screen. */
function change(t: NonNullable<ReturnType<typeof thread>>, all: Item[], base: AssistantTurn, seed: number): AssistantTurn {
  const w = t.wish;
  const q = t.start.toLowerCase();
  const pool = all.filter((i) => !w.without.some((x) => x.hit(i)));
  const before = t.latest.map((id) => all.find((i) => i.id === id)).filter((i): i is Item => !!i);
  const nothing = (why: string): AssistantTurn => ({ ...base, content: why, followUps: ['Something else', 'What should I wear today?'] });
  if (!canDress(pool)) return nothing(`${changed({ ...NO_WISH, without: w.without })}That doesn’t leave enough for an outfit. Add another piece, or change something else.`);
  // What they just asked for first; the older changes still count, they just aren't repeated.
  const lead = changed(t.now);
  const asked = occasionIn(t.now.rest) ?? occasionIn(q);
  if (isWeek(q) && !w.swap) return weekAnswer(pool, asked, seed, base, lead, w);

  const occasion = w.dress < 0 ? (asked === 'formal' ? 'smart' : 'casual') : asked;
  let lock = w.keep.filter((i) => pool.includes(i));
  let from = pool;
  if (w.swap) {
    // Only that one spot changes: no new coat or bag comes along.
    const worn = new Set(before.map((i) => i.category));
    from = pool.filter((i) => (i.category === w.swap ? !t.latest.includes(i.id) : worn.has(i.category)));
    if (!from.some((i) => i.category === w.swap)) return nothing(`That’s the only ${w.swap === 'shoes' ? 'pair of shoes' : w.swap === 'outerwear' ? 'layer' : w.swap} you have for this.`);
    const same = before.filter((i) => i.category !== w.swap && pool.includes(i));
    lock = [...same, ...lock.filter((i) => !same.some((x) => x.category === i.category))];
  }
  const than = t.now.warm ? warmth(before.filter((i) => pool.includes(i))) : undefined;
  const { looks } = looksFor(from, occasion, seed, { ...w, than, dressThan: t.now.dress ? dressiness({ items: before.filter((i) => pool.includes(i)) }) : undefined }, lock, t.shown);
  if (!looks.length) return nothing('I can’t make that work with what you own. Try changing something else.');
  const day = weekdayIn(q);
  const ids = looks.map((o) => o.items.map((i) => i.id));
  // Asked for warmer, but there is nothing warmer to give: say so.
  const short = t.now.warm > 0 && warmth(looks[0].items) <= warmth(before);
  const plain = t.now.dress > 0 && dressiness(looks[0]) <= dressiness({ items: before }) + 0.01;
  const start = short || plain
    ? `${changed({ ...t.now, warm: short ? 0 : t.now.warm, dress: plain ? 0 : t.now.dress })}${short ? 'That’s about as warm as this gets. ' : ''}${plain ? 'That’s the dressiest you have for this. ' : ''}`
    : lead;
  return {
    ...base,
    content: `${start}${describe(looks[0])}`,
    outfits: ids.map((itemIds, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds })),
    actions: [day ? { type: 'plan', label: `Plan the first for ${new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' })}`, day, itemIds: ids[0] } : { type: 'wear', label: 'Wearing the first today', itemIds: ids[0] }],
    followUps: tweaks(w, asked),
  };
}

export function localAnswer(question: string, ctx: AssistantContext, photo?: string, history: AssistantTurn[] = []): AssistantTurn {
  const q = question.toLowerCase();
  const all = ctx.wardrobe.filter((i) => !i.away);
  const first = wishIn(question, ctx.wardrobe);
  const pool = first.without.length ? all.filter((i) => !first.without.some((x) => x.hit(i))) : all;
  const base: AssistantTurn = { role: 'assistant', content: '', source: 'device', at: Date.now() };
  const nudges = ctx.shopNudges !== false;
  const seed = Date.now() % 997;
  const owned = new Set(ctx.wardrobe.map((i) => i.id));
  const money0 = (n: number) => `$${n % 1 ? n.toFixed(2) : n}`;

  if (photo) {
    return {
      ...base,
      content: 'Reading photos needs the AI connection. You can add it to your closet, or browse Shop for something like it.',
      actions: [
        { type: 'addToCloset', label: 'Add to my closet' },
        ...(nudges ? [{ type: 'go' as const, label: 'Browse Shop', to: 'shop' as const }] : []),
        ...(ctx.canSearch ? [{ type: 'search' as const, label: 'Find it in stores', query: question || 'this piece' }] : []),
      ],
    };
  }

  if (/^(hi+|hiya|hey+|hello|yo|good (morning|afternoon|evening))( there| hanger)?[\s!.?]*$/.test(q))
    return { ...base, content: 'Hi! What are you getting dressed for?', followUps: ['What should I wear today?', 'Plan my week'] };
  if (/^(thanks?( you| u)?( so much| a lot)?|thx|ty|cheers)[\s!.]*$/.test(q)) return { ...base, content: 'Anytime.' };

  const about = photo ? undefined : thread(question, history, ctx.wardrobe);
  if (about) return change(about, all, base, seed);

  // Wanting to buy less, or asking what isn't getting worn: always answer from the closet.
  if (/buy less|stop buying|shop less|spend less|not wearing|not worn|don.?t wear|haven.?t worn|never wear|forgot|neglect|least worn|unworn|declutter|sitting in my|what i (already )?(own|have)/.test(q)) {
    if (!pool.length) return { ...base, content: 'Add your clothes first, and I’ll show you what’s getting forgotten.', actions: [{ type: 'go', label: 'Add clothes', to: 'closet' }] };
    const found = rediscover(pool, 3);
    const names = found.map((f) => f.item.name.toLowerCase());
    return {
      ...base,
      content: found.length
        ? `Wear what you have first. Your ${list(names)} ${found.length === 1 ? 'is' : 'are'} worn least, so here’s a way to wear each.`
        : 'Add a top, a bottom and shoes, and I’ll find new ways to wear them.',
      outfits: found.map((f) => ({ title: `Bring back the ${f.item.name.toLowerCase()}`, itemIds: f.look.items.map((i) => i.id) })),
      actions: found[0] ? [{ type: 'wear', label: 'Wearing the first today', itemIds: found[0].look.items.map((i) => i.id) }] : [],
    };
  }

  // "Find cheaper alternatives to the off-white chunky sneakers (about $135)"
  if (/cheaper|less expensive|lower price|alternative/.test(q)) {
    const ref = [...ctx.shop].sort((a, b) => b.name.length - a.name.length).find((i) => q.includes(i.name.toLowerCase()));
    const cap = budgetIn(q) ?? ref?.price;
    const cands = ctx.shop
      .filter((i) => !owned.has(i.id) && i.id !== ref?.id && i.price != null && (cap == null || i.price < cap) && (!ref || (i.category === ref.category && (i.shape === ref.shape || i.styles.some((x) => ref.styles.includes(x))))))
      .map((i) => ({ i, s: matchStats(i, ctx.wardrobe) }))
      .sort((a, b) => Number(b.i.shape === ref?.shape) - Number(a.i.shape === ref?.shape) || a.i.price! / Math.max(1, a.s.outfits) - b.i.price! / Math.max(1, b.s.outfits))
      .slice(0, 3);
    return {
      ...base,
      content: cands.length
        ? `Cheaper than the ${ref ? ref.name.toLowerCase() : 'one you picked'}${cap != null ? ` (${money0(cap)})` : ''}, and they still work with your clothes.`
        : `Nothing in Shop is cheaper${ref ? ` than the ${ref.name.toLowerCase()}` : ''} right now.`,
      picks: cands.map(({ i, s }) => ({
        itemId: i.id,
        reason: `${money0(i.price!)}${cap != null ? `, ${money0(Math.round(cap - i.price!))} less` : ''}. ${s.outfits ? `${s.outfits} new outfits with your clothes.` : 'Harder to style with what you own.'}`,
      })),
      actions: [{ type: 'go', label: 'See all in Shop', to: 'shop' }],
    };
  }

  // Shopping questions, including a budget.
  if (/buy|shop|need|recommend|missing|get next|add to my|new piece|gift|purchase|budget|cheap|afford|worth getting|piece would|under \$?\d/.test(q)) {
    if (!nudges) {
      const found = rediscover(pool, 1)[0];
      return {
        ...base,
        content: found
          ? `You turned shopping suggestions off, so here’s something new from what you own: ${lower(describe(found.look))}`
          : 'You turned shopping suggestions off. Add your clothes and I’ll find new ways to wear them.',
        outfits: found ? [{ title: `Bring back the ${found.item.name.toLowerCase()}`, itemIds: found.look.items.map((i) => i.id) }] : [],
        actions: found ? [{ type: 'wear', label: 'Wearing it today', itemIds: found.look.items.map((i) => i.id) }] : [{ type: 'go', label: 'Add clothes', to: 'closet' }],
      };
    }
    const budget = budgetIn(q);
    const value = budget != null || /cheap|value|afford|student|tight/.test(q);
    let picks = shopPicks({ ...ctx, maxPrice: budget ?? ctx.maxPrice }, value ? 24 : 3);
    if (budget != null) picks = picks.filter((p) => p.item.price != null && p.item.price <= budget);
    if (value) picks = [...picks].filter((p) => p.outfits).sort((a, b) => (a.item.price ?? 999) / Math.max(1, a.outfits) - (b.item.price ?? 999) / Math.max(1, b.outfits)).slice(0, 3);
    const top = picks[0];
    return {
      ...base,
      content: !picks.length
        ? budget != null
          ? `Nothing in Shop under ${money0(budget)} adds much to your closet yet.`
          : 'Nothing here beats what you already own.'
        : value && top?.item.price != null
          ? `Best value${budget != null ? ` under ${money0(budget)}` : ''}: the ${top.item.name.toLowerCase()} adds ${top.outfits} outfits for ${money0(top.item.price)}.`
          : 'These add the most outfits to what you own.',
      picks: picks.map((p) => ({ itemId: p.item.id, reason: p.reasons.join('. ') })),
      actions: ctx.canSearch
        ? [{ type: 'search', label: 'Search stores for more', query: top ? `${colorName(top.item.color)} ${SHAPES[top.item.shape].label}` : 'wardrobe basics' }]
        : [{ type: 'go', label: 'See all in Shop', to: 'shop' }],
    };
  }

  if (/pack|trip|travel|holiday|vacation|getaway|flying|flight/.test(q)) {
    const days = tripDays(q);
    const place = placeIn(question);
    const occ = OCCASIONS.find(([re]) => re.test(q))?.[1];
    const occasions: Style[] | undefined = occ ? (occ === 'formal' ? ['casual', 'formal'] : occ === 'smart' ? ['smart', 'casual'] : [occ]) : undefined;
    const what = `${days ? `${days}-day ` : ''}${place ? `trip to ${place}` : 'trip'}`;
    return {
      ...base,
      content: `I set the packing planner up for your ${what}${occasions ? ` (${occasions.join(' and ')})` : ''}.${place ? ` Pick the weather for ${place} there; I can’t look it up without the AI connection.` : ''}`,
      actions: [{ type: 'go', label: 'Open the packing planner', to: 'pack', pack: { ...(days ? { days } : {}), ...(occasions ? { occasions } : {}) } }],
      followUps: ['Plan my week', 'What should I wear today?'],
    };
  }

  if (!canDress(pool)) {
    return {
      ...base,
      content: ctx.wardrobe.length ? `Add ${stillNeeds(pool) || 'a few more pieces'}, and I’ll put outfits together.` : 'Your closet is empty. Add a few pieces, or load the sample closet, and I’ll put outfits together.',
      actions: [{ type: 'go', label: 'Add clothes', to: 'closet' }],
    };
  }

  if (isWeek(q)) return weekAnswer(pool, occasionIn(q), seed, base);

  // "New ways to wear my white cotton tee": every outfit has to include it.
  const named = first.keep.find((i) => pool.includes(i));
  if (named) {
    const { looks } = looksFor(pool, occasionIn(first.rest), seed, first, [named]);
    if (looks.length) {
      const ids = looks.map((o) => o.items.map((i) => i.id));
      return {
        ...base,
        content: `${looks.length === 1 ? 'One way' : `${['', '', 'Two', 'Three'][looks.length]} ways`} to wear your ${named.name.toLowerCase()}. ${describe(looks[0])}`,
        outfits: ids.map((itemIds, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds })),
        actions: [{ type: 'wear', label: 'Wearing the first today', itemIds: ids[0] }],
        followUps: tweaks(first),
      };
    }
  }

  const occasion = occasionIn(first.rest);
  const wearish = occasion || (first.any && !first.other) || /wear|outfit|dress|look|today|tonight|tomorrow|style me|fit\b|put together|goe?s? with|pair with/.test(q);
  if (!wearish)
    return {
      ...base,
      content: 'I can’t answer that one without the AI connection. I can still pick outfits, plan your week or pack for a trip.',
      followUps: ['What should I wear today?', 'Plan my week'],
    };
  const { looks, relaxed } = looksFor(pool, occasion, seed, first);
  const day = weekdayIn(q);
  const pick = looks[0]?.items.map((i) => i.id) ?? [];
  const note =
    occasion && relaxed
      ? relaxed === 'any'
        ? `You don’t have a full ${occasion} outfit yet, so this is the closest. `
        : `You don’t have a full ${occasion} outfit yet, so this is ${relaxed === 'smart' ? 'the smartest you own' : `your best ${relaxed} option`}. `
      : '';
  return {
    ...base,
    content: `${note}${looks[0] ? describe(looks[0]) : ''}`,
    outfits: looks.map((o, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds: o.items.map((i) => i.id) })),
    actions: pick.length
      ? [day ? { type: 'plan', label: `Plan the first for ${new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' })}`, day, itemIds: pick } : { type: 'wear', label: 'Wearing the first today', itemIds: pick }]
      : [{ type: 'go', label: 'Add clothes', to: 'closet' }],
    followUps: pick.length ? tweaks(first, occasion) : undefined,
  };
}
