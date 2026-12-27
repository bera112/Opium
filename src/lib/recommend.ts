import { priceValue } from './money';
import type { Category, Item, SavedOutfit, Shape, Signal, SignalKind, Style } from '../types';
import { CATEGORIES, SEASONS, SHAPES, STYLES } from '../types';
import { colorName, hexToHsl, isNeutral } from './colors';
import { countOutfits, matchStats } from './outfits';

/**
 * Hanger's recommender. It runs on the device, with no network, and learns from everything you do.
 *
 * 1. Every piece becomes a feature vector: garment type, category, style, season, colour
 *    (hue on a circle, lightness, saturation, neutral) and price band.
 * 2. Your taste is two vectors, built from your closet, your saved outfits and every
 *    interaction (view, try-on, store click, wishlist, buy, "not for me"). Each is weighted
 *    by how strong the signal is and fades with a 30-day half-life:
 *    a "like" vector and a "not for me" vector.
 * 3. Each candidate is scored on six things:
 *    - affinity: cosine similarity to the "like" vector, minus the "not for me" one;
 *    - utility: how many new outfits it makes with what you own;
 *    - gaps: what your closet is missing;
 *    - price fit: closeness to what you usually go for;
 *    - popularity: what other Hanger users save and buy (from the server, when available);
 *    - near-duplicate penalty: pieces too close to something you already own.
 * 4. A Thompson-sampling bandit per garment type keeps exploring things you might like,
 *    without repeating the same few types.
 * 5. Maximal marginal relevance picks a varied final list, and every pick says why.
 */

const SHAPE_KEYS = Object.keys(SHAPES) as Shape[];
const PRICE_BANDS = [30, 60, 120, 250];
export const DIM = SHAPE_KEYS.length + CATEGORIES.length + STYLES.length + SEASONS.length + 5 + PRICE_BANDS.length + 1;

const W_SIGNAL: Record<SignalKind, number> = { view: 0.4, tryon: 0.9, click: 1.6, wish: 2, unwish: -0.8, dismiss: -2.5, buy: 3 };
const HALF_LIFE = 30 * 24 * 3600 * 1000;

type Featured = Pick<Item, 'shape' | 'color' | 'styles' | 'price'> & { category?: Category; seasons?: Item['seasons'] };

export function features(i: Featured): Float64Array {
  const v = new Float64Array(DIM);
  let o = 0;
  v[o + SHAPE_KEYS.indexOf(i.shape)] = 1;
  o += SHAPE_KEYS.length;
  v[o + CATEGORIES.indexOf(i.category ?? SHAPES[i.shape].category)] = 0.7;
  o += CATEGORIES.length;
  for (const s of i.styles) v[o + STYLES.indexOf(s)] = 1 / Math.sqrt(i.styles.length || 1);
  o += STYLES.length;
  for (const s of i.seasons ?? []) v[o + SEASONS.indexOf(s)] = 0.4 / Math.sqrt(i.seasons!.length);
  o += SEASONS.length;
  const { h, s, l } = hexToHsl(i.color);
  const rad = (h / 180) * Math.PI;
  v[o] = Math.cos(rad) * s * 0.8;
  v[o + 1] = Math.sin(rad) * s * 0.8;
  v[o + 2] = (l - 0.5) * 0.8;
  v[o + 3] = s * 0.5;
  v[o + 4] = isNeutral(i.color) ? 0.6 : 0;
  o += 5;
  if (i.price != null) {
    const band = PRICE_BANDS.findIndex((b) => i.price! <= b);
    v[o + (band === -1 ? PRICE_BANDS.length : band)] = 0.5;
  }
  return v;
}

function dot(a: Float64Array, b: Float64Array) {
  let s = 0;
  for (let k = 0; k < a.length; k++) s += a[k] * b[k];
  return s;
}
const norm = (a: Float64Array) => Math.sqrt(dot(a, a));
export function cosine(a: Float64Array, b: Float64Array) {
  const n = norm(a) * norm(b);
  return n ? dot(a, b) / n : 0;
}
function addInto(acc: Float64Array, v: Float64Array, w: number) {
  for (let k = 0; k < acc.length; k++) acc[k] += v[k] * w;
}

/** Small seeded generator so picks stay stable through a day instead of reshuffling on every render. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gamma(r: () => number, k: number): number {
  // Marsaglia–Tsang, k >= 1 here.
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number, v: number;
    do {
      const u1 = r() || 1e-9;
      const u2 = r();
      x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = r();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
function beta(r: () => number, a: number, b: number) {
  const x = gamma(r, a);
  return x / (x + gamma(r, b));
}

export interface Taste {
  like: Float64Array;
  dislike: Float64Array;
  /** Per garment type: successes and failures for the bandit. */
  arms: Map<Shape, { a: number; b: number }>;
  /** Typical price of things you engage with (median), if known. */
  priceAnchor?: number;
  /** How much the model knows (0 = nothing, 1 = plenty). */
  confidence: number;
  topStyles: Style[];
  topColors: string[];
  topShapes: Shape[];
}

export function learnTaste(wardrobe: Item[], saved: SavedOutfit[], signals: Signal[], lookup: (id: string) => Item | undefined, now = Date.now()): Taste {
  const like = new Float64Array(DIM);
  const dislike = new Float64Array(DIM);
  const arms = new Map<Shape, { a: number; b: number }>();
  const arm = (s: Shape) => arms.get(s) ?? (arms.set(s, { a: 1, b: 1 }), arms.get(s)!);
  const styleW = new Map<Style, number>();
  const colorW = new Map<string, number>();
  const shapeW = new Map<Shape, number>();
  const bump = <K,>(m: Map<K, number>, k: K, w: number) => m.set(k, (m.get(k) ?? 0) + w);
  const prices: number[] = [];

  const learn = (i: Featured & { id?: string }, w: number) => {
    addInto(w >= 0 ? like : dislike, features(i), Math.abs(w));
    if (w > 0) {
      i.styles.forEach((s) => bump(styleW, s, w));
      bump(colorW, colorName(i.color), w);
      bump(shapeW, i.shape, w);
    }
  };

  for (const i of wardrobe) learn(i, 1 + 0.25 * Math.min(i.worn ?? 0, 8));
  for (const o of saved) for (const id of o.itemIds) {
    const i = lookup(id);
    if (i) learn(i, 0.5 * (1 + Math.min(o.worn, 6)));
  }
  let evidence = 0;
  for (const s of signals) {
    const decay = Math.pow(0.5, Math.max(0, now - s.t) / HALF_LIFE);
    const w = W_SIGNAL[s.k] * decay;
    learn(s, w);
    evidence += Math.abs(w);
    const a = arm(s.shape);
    if (s.k === 'click' || s.k === 'wish' || s.k === 'buy') a.a += decay * (s.k === 'buy' ? 2 : 1);
    if (s.k === 'dismiss' || s.k === 'unwish') a.b += decay * 1.5;
    if (s.k === 'view') a.b += decay * 0.15;
    if (s.price != null && (s.k === 'click' || s.k === 'wish' || s.k === 'buy')) prices.push(s.price);
  }
  for (const i of wardrobe) if (i.price != null) prices.push(i.price);
  prices.sort((a, b) => a - b);
  const top = <K,>(m: Map<K, number>, n: number) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);

  return {
    like,
    dislike,
    arms,
    priceAnchor: prices.length >= 2 ? prices[Math.floor(prices.length / 2)] : undefined,
    confidence: Math.min(1, (wardrobe.length + evidence) / 40),
    topStyles: top(styleW, 2),
    topColors: top(colorW, 4),
    topShapes: top(shapeW, 4),
  };
}

export interface RecPick {
  item: Item;
  score: number;
  outfits: number;
  reasons: string[];
}

export interface RankOptions {
  limit?: number;
  maxPrice?: number;
  /** id -> 0..1, what other Hanger users save and buy. */
  popularity?: Map<string, number>;
  seed?: number;
  /** Variety vs. pure score, 0..1 (1 = score only). */
  lambda?: number;
}

const IDEAL: Partial<Record<Category, number>> = { top: 0.32, bottom: 0.2, outerwear: 0.12, shoes: 0.16, accessory: 0.1 };

/** Pieces some closets are full of and others never have. */
export const ONE_FAMILY = new Set<Shape>(['dress', 'jumpsuit', 'skirt', 'blouse', 'heels', 'flats']);

export function recommend(candidates: Item[], wardrobe: Item[], taste: Taste, opts: RankOptions = {}): RecPick[] {
  const limit = opts.limit ?? 8;
  const owned = new Set(wardrobe.map((i) => i.id));
  const ownedF = wardrobe.map((i) => ({ i, f: features({ ...i, price: undefined, seasons: [] }) }));
  const r = rng(opts.seed ?? Number(new Date().toISOString().slice(0, 10).replace(/-/g, '')));
  const pool = candidates.filter((c) => !owned.has(c.id) && (opts.maxPrice == null || c.price == null || priceValue(c)! <= opts.maxPrice));

  // Utility is relative within a category: scarves "go with everything" by nature.
  const stats = new Map(pool.map((c) => [c.id, matchStats(c, wardrobe)]));
  const bestIn = new Map<Category, number>();
  for (const c of pool) bestIn.set(c.category, Math.max(bestIn.get(c.category) ?? 0, stats.get(c.id)!.outfits));

  const counts = new Map<Category, number>();
  for (const i of wardrobe) counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
  const hasLike = norm(taste.like) > 0;
  // A closet without dresses, skirts or heels probably isn't shopping for them, unless the person has shown interest.
  const wearsFamily = wardrobe.some((i) => ONE_FAMILY.has(i.shape)) || [...ONE_FAMILY].some((s) => (taste.arms.get(s)?.a ?? 1) > 1.5);
  const hasDislike = norm(taste.dislike) > 0;

  const scored = pool.map((c) => {
    const f = features(c);
    const st = stats.get(c.id)!;
    const affinity = (hasLike ? cosine(taste.like, f) : 0.5) - (hasDislike ? 0.6 * Math.max(0, cosine(taste.dislike, f)) : 0);
    const utility = st.outfits / Math.max(1, bestIn.get(c.category) ?? 1);
    const share = (counts.get(c.category) ?? 0) / Math.max(1, wardrobe.length);
    const ideal = IDEAL[c.category] ?? 0;
    const gap = ideal ? Math.max(0, ideal - share) / ideal : 0;
    const dupSim = Math.max(0, ...ownedF.map(({ f: of }) => cosine(of, features({ ...c, price: undefined, seasons: [] }))));
    const dup = dupSim > 0.93 ? 0.35 : 0;
    const priceFit = taste.priceAnchor && c.price ? Math.exp(-(Math.log(c.price / taste.priceAnchor) ** 2) / (2 * 0.55 ** 2)) : 0.5;
    const pop = opts.popularity?.get(c.id) ?? 0;
    const arm = taste.arms.get(c.shape) ?? { a: 1, b: 1 };
    const explore = beta(r, arm.a, arm.b) - arm.a / (arm.a + arm.b);
    // Little history: lean on utility and gaps. Lots of history: lean on taste.
    const k = taste.confidence;
    const score =
      (0.28 + 0.2 * k) * affinity +
      (0.34 - 0.12 * k) * utility +
      0.14 * gap +
      0.1 * priceFit +
      0.12 * pop +
      0.16 * explore -
      dup -
      (c.category === 'accessory' ? 0.05 : 0) -
      (!wearsFamily && ONE_FAMILY.has(c.shape) ? 0.45 : 0);

    const reasons: string[] = [];
    if (affinity > 0.55 && taste.topStyles[0]) reasons.push(`Very ${taste.topStyles.join(' and ')}, like your closet`);
    else if (affinity > 0.4) reasons.push('Close to what you already wear');
    if (st.outfits) reasons.push(`${countOutfits(st.outfits, 'new outfit')} with ${st.partners} of your pieces`);
    if (gap > 0.5) reasons.push(`Fills a gap: you have few ${c.category === 'shoes' ? 'shoes' : c.category === 'accessory' ? 'accessories' : c.category === 'outerwear' ? 'jackets and coats' : c.category === 'dress' ? 'dresses' : `${c.category}s`}`);
    if (taste.priceAnchor && c.price && priceFit > 0.8) reasons.push('In your usual price range');
    if (pop > 0.5) reasons.push('Popular with people who dress like you');
    if (explore > 0.18 && reasons.length < 2) reasons.push('Something a little new for you');
    if (!reasons.length) reasons.push('Goes with your colours');
    return { item: c, score, outfits: st.outfits, reasons: reasons.slice(0, 3), f };
  });

  // Maximal marginal relevance: each next pick trades score against similarity to the ones already picked.
  const lambda = opts.lambda ?? 0.72;
  const picked: typeof scored = [];
  const left = scored.sort((a, b) => b.score - a.score).slice(0, 80);
  while (picked.length < limit && left.length) {
    let best = 0;
    let bestVal = -Infinity;
    for (let n = 0; n < left.length; n++) {
      const sim = picked.length ? Math.max(...picked.map((p) => cosine(p.f, left[n].f))) : 0;
      const val = lambda * left[n].score - (1 - lambda) * sim;
      if (val > bestVal) (bestVal = val), (best = n);
    }
    picked.push(left.splice(best, 1)[0]);
  }
  return picked.map(({ item, score, outfits, reasons }) => ({ item, score, outfits, reasons }));
}

/** What to hunt for online next: plain-words briefs the AI shopper (server) turns into searches. */
export function wants(wardrobe: Item[], taste: Taste): string[] {
  const out: string[] = [];
  const counts = new Map<Category, number>();
  for (const i of wardrobe) counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
  const style = taste.topStyles[0] ?? 'casual';
  const colors = taste.topColors.slice(0, 2).join(' or ').toLowerCase() || 'neutral';
  for (const [cat, ideal] of Object.entries(IDEAL) as [Category, number][]) {
    if ((counts.get(cat) ?? 0) / Math.max(1, wardrobe.length) < ideal * 0.6) out.push(`${style} ${cat === 'shoes' ? 'shoes' : cat} in ${colors}`);
  }
  const liked = [...taste.arms.entries()].filter(([, a]) => a.a > a.b + 0.5).sort((x, y) => y[1].a - x[1].a)[0];
  if (liked) out.push(`another ${SHAPES[liked[0]].label.toLowerCase()}, since you keep saving them`);
  return out.slice(0, 4);
}
