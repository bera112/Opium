import { purposeOf, worn, type Purpose } from './styles';
import type { Category, Item, Season, Shape, Style } from '../types';
import { STYLES } from '../types';
import { craft } from './craft';
import { colorName, harmony, hexToHsl, isNeutral, type HarmonyKind } from './colors';

export interface ScoredOutfit {
  key: string;
  items: Item[];
  /** 0..1 */
  score: number;
  reasons: string[];
}

export interface GenerateOptions {
  occasion?: Style | 'any';
  season?: Season | 'any';
  /** Items that must appear in every outfit (max one per category). */
  lock?: Item[];
  limit?: number;
  seed?: number;
  includeAccessories?: boolean;
  /** Also allow pieces tagged for the season before or after (a shirt under a winter coat); they score lower. */
  nearSeason?: boolean;
  /** The most combinations to try; a big closet has far more, so it tries a random share. */
  tries?: number;
  /** What the day is for, so rain boots come out in the rain and trunks at the beach. */
  purposes?: Purpose[];
  /** Drop near-duplicate outfits so results feel varied. Default true. */
  diverse?: boolean;
}

const SLOT_ORDER: Category[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];
const MAX_COMBOS = 4000;

export function sortBySlot(items: Item[]): Item[] {
  return [...items].sort((a, b) => SLOT_ORDER.indexOf(a.category) - SLOT_ORDER.indexOf(b.category));
}

export function outfitKey(items: Item[]): string {
  return items.map((i) => i.id).sort().join('|');
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KIND_LABEL: Partial<Record<HarmonyKind, string>> = {
  monochrome: 'Tonal color story',
  analogous: 'Analogous colors',
  complementary: 'Complementary contrast',
};

const FORMALITY: Record<Style, number> = { sporty: -1, street: -0.3, casual: 0, smart: 1, formal: 2 };

/** How much each kind of piece keeps you warm. Rough, but enough to tell a coat day from a tee day. */
const WARMTH: Partial<Record<Shape, number>> = {
  tee: 1, shirt: 1, blouse: 1, cardigan: 2, hoodie: 2.5, knit: 3,
  blazer: 1.5, jacket: 2, coat: 4,
  shorts: -1, skirt: -0.5, dress: 1, jumpsuit: 1.5,
  boots: 0.5, sandals: -1, scarf: 0.75, beanie: 0.5,
};
export const warmth = (items: Item[]) => items.reduce((n, i) => n + (worn(i) ? 0 : (WARMTH[i.shape] ?? 0)), 0);
/** The least that feels right outside. */
const WARM_ENOUGH: Partial<Record<Season, number>> = { winter: 6, fall: 3 };

const NEXT_TO: Record<Season, Season[]> = { winter: ['fall', 'spring'], spring: ['winter', 'summer'], summer: ['spring', 'fall'], fall: ['summer', 'winter'] };

const isOnly = (i: Item, s: Style, others: Style[]) => i.styles.includes(s) && !others.some((o) => i.styles.includes(o));

/** Jeans and trousers get worn all year, whatever the label says. Shorts and linen don't. */
export const allYear = (i: Item) => (i.shape === 'jeans' || i.shape === 'trousers') && !/linen/i.test(i.name);
/** Suits the occasion. A smart dress is right for a wedding even when nobody called it formal. */
export const suitsStyle = (i: Item, s: Style) => i.styles.includes(s) || (s === 'formal' && (i.category === 'dress' || i.shape === 'coat') && i.styles.includes('smart'));

/** The next look for Shuffle: one of the best, and as different as possible from the last few. Best first in `pool`. */
export function nextLook<T extends { items: Item[]; score: number }>(pool: T[], recent: string[][]): T | undefined {
  const floor = (pool[0]?.score ?? 0) - 0.16;
  const last = recent.slice(-4).reverse();
  const cost = (o: T, n: number) =>
    (0.5 * n) / pool.length +
    last.reduce((sum, ids, ago) => sum + o.items.filter((i) => ids.includes(i.id)).reduce((s, i) => s + (i.category === 'shoes' || i.category === 'accessory' ? 0.12 : i.category === 'outerwear' ? 0.2 : 0.4), 0) / (ago + 1), 0);
  let best: { o: T; c: number } | undefined;
  pool.forEach((o, n) => {
    if (o.score < floor) return;
    const c = cost(o, n);
    if (!best || c < best.c) best = { o, c };
  });
  return best?.o;
}

/** Several looks in a row, each as different as it can be from the ones before it. */
export function spread(pool: ScoredOutfit[], n: number): ScoredOutfit[] {
  const out: ScoredOutfit[] = [];
  let left = pool;
  while (out.length < n && left.length) {
    const next = nextLook(left, out.map((o) => o.items.map((i) => i.id))) ?? left[0];
    out.push(next);
    left = left.filter((o) => o !== next);
  }
  return out;
}

/** Too small for their color to matter: gold goes with everything. */
const TINY = new Set<Shape>(['jewelry', 'watch', 'sunglasses']);

export function scoreOutfit(items: Item[], season?: Season | 'any', occasion?: Style | 'any'): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  /** Things that pull the score down; shown first so the score explains itself. */
  const bad: string[] = [];

  // 1. Color harmony across every pair of pieces.
  const cloth = items.filter((i) => !TINY.has(i.shape));
  let sum = 0;
  let pairs = 0;
  let worst = 1;
  for (let i = 0; i < cloth.length; i++) {
    for (let j = i + 1; j < cloth.length; j++) {
      const h = harmony(cloth[i].color, cloth[j].color);
      sum += h.score;
      pairs++;
      worst = Math.min(worst, h.score);
    }
  }
  const color = pairs ? sum / pairs : 0.8;

  // 2. How many "loud" colors are competing.
  const chroma = cloth.filter((i) => !isNeutral(i.color));
  // A statement is a piece of clothing. A red beanie on a grey outfit is a nice touch, not
  // a reason to put that beanie on every outfit.
  const statement = chroma.filter((i) => i.category !== 'accessory');
  let bold: number;
  if (chroma.length === 0) {
    bold = 0.75;
    reasons.push('Neutral palette');
  } else if (!statement.length && chroma.length === 1) {
    bold = 0.7;
    reasons.push(`A touch of ${colorName(chroma[0].color).toLowerCase()}`);
  } else if (chroma.length === 1) {
    bold = 1;
    reasons.push(`${colorName(chroma[0].color)} as the statement`);
  } else if (chroma.length === 2) {
    bold = 0.8;
    const k = harmony(chroma[0].color, chroma[1].color).kind;
    if (KIND_LABEL[k]) reasons.push(KIND_LABEL[k]!);
  } else {
    bold = 0.4;
  }

  // 3. Style coherence.
  let best: Style = 'casual';
  let bestCount = 0;
  for (const s of STYLES) {
    const c = items.filter((i) => i.styles.includes(s)).length;
    if (c > bestCount || (c === bestCount && s === occasion)) {
      best = s;
      bestCount = c;
    }
  }
  const coherence = items.length ? bestCount / items.length : 0;
  if (coherence === 1) reasons.push(`Cohesive ${best} look`);
  else if (coherence >= 0.75) reasons.push(`Mostly ${best}`);

  let penalty = 0;
  const formalOnly = items.some((i) => isOnly(i, 'formal', ['casual', 'street', 'sporty']));
  const sportyOnly = items.some((i) => isOnly(i, 'sporty', ['smart', 'formal']));
  if (formalOnly && sportyOnly) penalty += 0.25;
  const hues = new Set(chroma.map((i) => colorName(i.color)));
  if (hues.has('Red') && (hues.has('Green') || hues.has('Forest'))) {
    penalty += 0.12;
    bad.push('Red and green look like Christmas');
  }
  // One thing gets to be loud. A bright extra next to a bright sweater only helps when it repeats the color.
  const rival = chroma.some((x) => x.category === 'accessory' && statement.some((s) => !['monochrome', 'analogous'].includes(harmony(x.color, s.color).kind)));
  if (rival) penalty += 0.06;
  // Dressiness should roughly agree: a blazer with track pants, or heels with a hoodie, reads off.
  const level = (i: Item) => {
    const v = i.styles.map((s) => FORMALITY[s]);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  };
  const core = items.filter((i) => i.category !== 'accessory');
  const levels = core.map(level);
  const spread = levels.length ? Math.max(...levels) - Math.min(...levels) : 0;
  if (spread > 1.25) {
    penalty += 0.06 * (spread - 1.25) + 0.03;
    bad.push('Mixes dressy and casual');
  }

  // 4. Season / completeness.
  const hasOuter = items.some((i) => i.category === 'outerwear');
  if (season === 'summer' && hasOuter) penalty += 0.12;
  if (season === 'winter' && !hasOuter) penalty += 0.08;
  if ((season === 'fall' || season === 'winter') && hasOuter) reasons.push('Layered for the cold');
  const enough = season && season !== 'any' ? WARM_ENOUGH[season] : undefined;
  if (enough) penalty += Math.min(0.1, 0.04 * Math.max(0, enough - warmth(items)));
  if (!items.some((i) => i.category === 'shoes')) penalty += 0.1;
  // Pieces made for another season (shorts in December, a wool coat in July).
  if (season && season !== 'any') {
    const off = items.filter((i) => i.seasons.length && i.seasons.length < 4 && !i.seasons.includes(season) && !allYear(i));
    if (off.length) {
      penalty += 0.1 * off.length;
      bad.push(`${off[0].name} is more for ${off[0].seasons.join('/')}`);
    }
  }
  // Pieces from opposite seasons (shorts + wool coat, sandals + beanie…) look off.
  const seasonal = items.filter((i) => i.seasons.length && i.seasons.length < 4);
  const shared = seasonal.reduce<Season[] | null>((acc, i) => (acc ? acc.filter((s) => i.seasons.includes(s)) : [...i.seasons]), null);
  const summery = items.some((i) => i.shape === 'shorts' || i.shape === 'sandals');
  if ((shared && shared.length === 0) || (summery && items.some((i) => !worn(i) && (i.shape === 'coat' || i.shape === 'beanie' || i.shape === 'scarf' || i.shape === 'boots')))) {
    penalty += 0.18;
    bad.push('Mixed seasons');
  }

  // 5. Contrast: everything at the same lightness looks flat; one light/dark break helps.
  const ls = core.map((i) => hexToHsl(i.color).l);
  const range = ls.length > 1 ? Math.max(...ls) - Math.min(...ls) : 1;
  // A suit is meant to match itself.
  if (range < 0.12 && !items.some((i) => i.shape === 'blazer' && items.some((x) => x.shape === 'trousers' && x.color === i.color))) {
    penalty += 0.05;
    bad.push('Little contrast');
  } else if (range > 0.45 && chroma.length <= 1) reasons.push('Crisp light-dark contrast');

  // 6. The small rules: shoes, denim, matching leather.
  const small = craft(items, season);
  if (small.clash) {
    bad.push('Prints compete a bit');
    const calm = reasons.findIndex((r) => r.startsWith('Neutral'));
    if (calm >= 0) reasons.splice(calm, 1);
  }
  if (small.good && !(small.good.startsWith('One print') && reasons.some((r) => /statement/.test(r)))) reasons.splice(Math.min(1, reasons.length), 0, small.good);

  if (worst < 0.45 || chroma.length >= 3) bad.push('Colors compete a bit');

  const score = Math.max(0, Math.min(1, 0.45 * color + 0.2 * bold + 0.35 * coherence - penalty + small.delta));
  return { score, reasons: [...bad, ...reasons] };
}

/** Every suit here, as its two halves. */
export const suitsIn = (items: Item[]): [Item, Item][] =>
  items.flatMap((jacket) => {
    if (jacket.shape !== 'blazer' || !/\b(?:suit|tux)/i.test(jacket.name)) return [];
    const legs = items.find((i) => i.category === 'bottom' && /\b(?:suit|tux)/i.test(i.name) && i.color === jacket.color);
    return legs ? [[jacket, legs] as [Item, Item]] : [];
  });
export const suitOf = (items: Item[]): [Item, Item] | undefined => suitsIn(items)[0];

export function generateOutfits(pool: Item[], opts: GenerateOptions = {}): ScoredOutfit[] {
  const { occasion = 'any', season = 'any', lock = [], limit = 12, seed = 1, includeAccessories = true, diverse = true, nearSeason = false, tries = MAX_COMBOS, purposes = [] } = opts;
  const lockIds = new Set(lock.map((i) => i.id));
  // A straw hat needs sun, gym shorts a gym. When they're the only shoes or trousers there are, they'll do.
  const everyday = new Set(pool.filter((i) => !purposeOf(i)).map((i) => i.category));
  const waits = (i: Item) => {
    const p = purposeOf(i);
    if (!p || purposes.includes(p)) return false;
    if (p === 'sun') return season === 'fall' || season === 'winter' || purposes.includes('gym') || purposes.includes('wet');
    // Gym shorts are fine on a summer day for someone with no others. A sports bra isn't a top.
    if (p === 'gym' && (occasion === 'sporty' || (season === 'summer' && i.shape === 'shorts' && !pool.some((x) => x.shape === 'shorts' && !purposeOf(x))))) return false;
    return p === 'bride' || p === 'xmas' || p === 'bed' || everyday.has(i.category) || i.category === 'accessory' || i.category === 'outerwear';
  };
  // No winter coat: a fall one over a sweater beats going out without.
  const coatless = season === 'winter' && !pool.some((i) => i.category === 'outerwear' && (!i.seasons.length || i.seasons.includes('winter')));
  // Under a suit jacket, a plain oxford shirt is formal enough.
  const jacketed = pool.some((i) => i.shape === 'blazer' && i.styles.includes('formal'));
  const fits = (i: Item) =>
    lockIds.has(i.id) ||
    worn(i) ||
    ((season === 'any' || i.seasons.length === 0 || allYear(i) || i.seasons.includes(season) || ((nearSeason || (coatless && i.category === 'outerwear')) && NEXT_TO[season].some((s) => i.seasons.includes(s)))) &&
      (occasion === 'any' || suitsStyle(i, occasion) || (occasion === 'formal' && jacketed && i.shape === 'shirt' && i.styles.includes('smart'))));

  // Photos used to be saved for all four seasons: a coat in July and shorts in January still stay home.
  const off = (i: Item) => i.seasons.length === 4 && ((season === 'summer' && ['coat', 'gloves', 'beanie', 'hoodie', 'knit', 'boots'].includes(i.shape)) || (season === 'winter' && (i.shape === 'sandals' || /\b(?:crop(?:ped)? (?:top|tee|tank)|bralette|tube top)\b/i.test(i.name) || (i.shape === 'shorts' && occasion !== 'sporty')))) && !worn(i) && (i.category === 'outerwear' || i.category === 'accessory' || pool.some((o) => o !== i && o.category === i.category && o.shape !== i.shape));

  const seen = new Set<string>();
  const all: Item[] = [];
  for (const i of [...lock, ...pool]) {
    if (seen.has(i.id) || !fits(i) || (!lockIds.has(i.id) && (waits(i) || off(i)))) continue;
    seen.add(i.id);
    all.push(i);
  }

  const lockedBy = (c: Category) => lock.find((i) => i.category === c);
  const slot = (c: Category) => {
    const l = lockedBy(c);
    return l ? [l] : all.filter((i) => i.category === c);
  };

  const tops = slot('top');
  const bottoms = slot('bottom');
  const dresses = slot('dress');
  const bases: Item[][] = [];
  const lockedDress = lockedBy('dress');
  const lockedSeparates = lockedBy('top') || lockedBy('bottom');
  if (!lockedDress) for (const t of tops) for (const b of bottoms) bases.push([t, b]);
  if (!lockedSeparates) for (const d of dresses) bases.push([d]);
  if (!bases.length) return [];

  const opt = (c: Category, optional: boolean): (Item | null)[] => {
    const l = lockedBy(c);
    if (l) return [l];
    const list = all.filter((i) => i.category === c);
    return optional || !list.length ? [null, ...list] : list;
  };
  const outers = opt('outerwear', true);
  const shoes = opt('shoes', false);
  // Someone who wears a hijab or a turban wears one with every outfit.
  const always = includeAccessories && !lockedBy('accessory') ? all.filter(worn) : [];
  const accs = always.length ? always : includeAccessories || lockedBy('accessory') ? opt('accessory', true) : [null];

  const chosen = lockedBy('accessory');
  const beside = chosen && !worn(chosen) ? all.filter(worn) : [];
  const total = bases.length * outers.length * shoes.length * accs.length;
  const rand = mulberry32(seed);
  const results = new Map<string, ScoredOutfit>();

  const suits = suitsIn(pool);
  const consider = (b: Item[], o: Item | null, s: Item | null, a: Item | null) => {
    // A tie needs a collar, and a dress its own waist.
    if (a && !lockIds.has(a.id) && ((a.shape === 'tie' && !b.some((i) => i.shape === 'shirt' || i.shape === 'blouse')) || (a.shape === 'belt' && b[0].category === 'dress'))) return;
    const with2 = beside.length ? beside[Math.floor(rand() * beside.length)] : null;
    const items = sortBySlot([...b, o, s, a, with2].filter((x): x is Item => !!x));
    const key = outfitKey(items);
    if (results.has(key)) return;
    const { score, reasons } = scoreOutfit(items, season, occasion);
    // Half a suit wears out faster than the other half, and looks like a mistake.
    const half = suits.length && !suitOf(items) && suits.some((s) => s.some((i) => !lockIds.has(i.id) && items.includes(i))) ? 0.2 : 0;
    results.set(key, { key, items, score: Math.max(0, score - half), reasons });
  };

  if (total <= tries) {
    for (const b of bases) for (const o of outers) for (const s of shoes) for (const a of accs) consider(b, o, s, a);
  } else {
    const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
    for (let n = 0; n < tries; n++) consider(pick(bases), pick(outers), pick(shoes), pick(accs));
  }

  // Small seeded jitter so "shuffle" surfaces different, still-good outfits.
  const ranked = [...results.values()]
    .map((o) => ({ o, r: o.score + rand() * 0.09 }))
    .sort((x, y) => y.r - x.r)
    .map((x) => x.o);

  if (!diverse) return ranked.slice(0, limit);

  const picked: ScoredOutfit[] = [];
  const pickedSets: Set<string>[] = [];
  const pass = (maxShared: (free: number) => number) => {
    for (const o of ranked) {
      if (picked.length >= limit) return;
      if (picked.includes(o)) continue;
      const free = o.items.filter((i) => !lockIds.has(i.id));
      const limitShared = maxShared(free.length);
      const clash = pickedSets.some((set) => free.filter((i) => set.has(i.id)).length > limitShared);
      if (clash) continue;
      picked.push(o);
      pickedSets.push(new Set(o.items.map((i) => i.id)));
    }
  };
  pass((free) => Math.max(1, Math.floor(free * 0.5)));
  pass((free) => free - 1); // top up with anything that isn't an exact repeat
  return picked;
}

export interface MatchStats {
  /** Distinct owned pieces that make a good outfit with the item. */
  partners: number;
  /** Count of good core outfits (no accessories) the item creates. */
  outfits: number;
  best: number;
}

export const GOOD = 0.78;

/** What a piece does for a closet only changes when the closet does, and Shop, Ask and the item sheet all ask. */
const known = new WeakMap<Item[], WeakMap<Item, MatchStats>>();
/** Enough combinations to rank pieces by; past this the counts are estimated from the share that was tried. */
const STATS_TRIES = 1500;

export function matchStats(item: Item, wardrobe: Item[]): MatchStats {
  let mine = known.get(wardrobe);
  if (!mine) known.set(wardrobe, (mine = new WeakMap()));
  const had = mine.get(item);
  if (had) return had;
  const pool = wardrobe.filter((w) => w.id !== item.id);
  const all = generateOutfits(pool, { lock: [item], includeAccessories: false, diverse: false, limit: Infinity, tries: STATS_TRIES });
  const good = all.filter((o) => o.score >= GOOD);
  const partners = new Set<string>();
  for (const o of good) for (const i of o.items) if (i.id !== item.id && i.category !== 'accessory') partners.add(i.id);
  const total = all.length ? combosWith(item, pool) : 0;
  const outfits = total > STATS_TRIES ? Math.round((good.length / all.length) * total) : good.length;
  const stats = { partners: partners.size, outfits, best: all.reduce((m, o) => Math.max(m, o.score), 0) };
  mine.set(item, stats);
  return stats;
}

/** How many ways there are to wear a piece, accessories aside. */
function combosWith(item: Item, pool: Item[]): number {
  const n = (c: Category) => (item.category === c ? 1 : pool.filter((i) => i.category === c).length);
  const separates = item.category === 'dress' ? 0 : n('top') * n('bottom');
  const dresses = item.category === 'top' || item.category === 'bottom' ? 0 : n('dress');
  return (separates + dresses) * (item.category === 'outerwear' ? 1 : n('outerwear') + 1) * Math.max(1, n('shoes'));
}

/** "12 new outfits", and past a hundred just "100+", since nobody counts that far. */
export const countOutfits = (n: number, word = 'outfit') => `${n > 100 ? '100+' : n} ${word}${n === 1 ? '' : 's'}`;


export function currentSeason(): Season {
  const m = new Date().getMonth();
  return m < 2 || m === 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'fall';
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const DAY = 24 * 3600 * 1000;

/**
 * Today's outfit: a strong, seasonal look that favours pieces you haven't worn lately.
 * Stable for the whole day; `offset` gives another option.
 */
export function todaysOutfit(
  wardrobe: Item[],
  offset = 0,
  weather?: { season: Season; needsLayer: boolean; wet: boolean },
  day = dayKey(),
  /** Pieces to steer away from, e.g. what you wore today when planning later this week. */
  avoid?: Set<string>,
): ScoredOutfit | undefined {
  // Each idea is a different outfit from the ones before it, and going back finds the same ones again.
  const known = ideas.get(wardrobe) ?? new Map<string, ScoredOutfit[]>();
  ideas.set(wardrobe, known);
  const key = JSON.stringify([day, weather, avoid && [...avoid].sort()]);
  const shown = known.get(key) ?? [];
  known.set(key, shown);
  offset = Math.max(0, offset);
  while (shown.length <= offset) {
    const next = shown.length ? pickIdea(wardrobe, shown.length, weather, day, avoid, shown) : firstIdea(wardrobe, weather, day, avoid, known);
    if (!next) return undefined;
    shown.push(next);
  }
  return shown[offset];
}

const ideas = new WeakMap<Item[], Map<string, ScoredOutfit[]>>();

/** The idea for each day of a week, one after the other, so a day repeats neither of the two before it. */
function firstIdea(wardrobe: Item[], weather: Parameters<typeof todaysOutfit>[2], day: string, avoid: Set<string> | undefined, known: Map<string, ScoredOutfit[]>): ScoredOutfit | undefined {
  const d = new Date(`${day}T12:00`);
  const before: ScoredOutfit[] = [];
  // A big closet seldom repeats, and looking back a whole week through it takes a while.
  for (let back = Math.min((d.getDay() + 6) % 7, wardrobe.length > 100 ? 2 : 6); back > 0; back--) {
    const at = dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back));
    const key = `day ${at} ${JSON.stringify(weather)}`;
    const o = known.get(key)?.[0] ?? pickIdea(wardrobe, 0, weather, at, undefined, [], before.slice(-2));
    if (!o) continue;
    known.set(key, [o]);
    before.push(o);
  }
  return pickIdea(wardrobe, 0, weather, day, avoid, [], before.slice(-2));
}

function pickIdea(wardrobe: Item[], offset: number, weather: { season: Season; needsLayer: boolean; wet: boolean } | undefined, day: string, avoid: Set<string> | undefined, shown: ScoredOutfit[], before: ScoredOutfit[] = []): ScoredOutfit | undefined {
  const seed = Number(day.replace(/-/g, '')) + offset * 7919;
  const season = weather?.season ?? currentSeason();
  // No winter coat? Then the trench still beats going without.
  const mine = new Map(wardrobe.map((i) => [i.id, i]));
  if ((weather?.needsLayer ?? season === 'winter') && !wardrobe.some((i) => i.category === 'outerwear' && (!i.seasons.length || i.seasons.includes(season))))
    wardrobe = wardrobe.map((i) => (i.category === 'outerwear' ? { ...i, seasons: [...i.seasons, season] } : i));
  const purposes: Purpose[] = weather?.wet ? ['wet'] : [];
  let pool = generateOutfits(wardrobe, { season, seed, limit: 30, purposes });
  if (!pool.length) pool = generateOutfits(wardrobe, { seed, limit: 30, purposes });
  const now = Date.now();
  // Every day favours a few different pieces, so the best-scoring jeans don't win all week.
  const mood = (i: Item) => mulberry32([...i.id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, seed))();
  const rank = (o: ScoredOutfit) => {
    const worn = o.items.reduce((s, i) => s + (i.worn ?? 0), 0) / o.items.length;
    const recent = o.items.filter((i) => i.lastWorn && now - i.lastWorn < 3 * DAY).length;
    const layered = o.items.some((i) => i.category === 'outerwear');
    // Weather: a layer when it's cool or wet, none when it's hot; no suede, satin or open shoes in the rain.
    let w = 0;
    if (weather?.needsLayer) w += layered ? 0.08 : -0.1;
    if (weather && !weather.needsLayer && weather.season === 'summer' && layered) w -= 0.1;
    if (weather?.wet) w -= 0.07 * o.items.filter((i) => ['shorts', 'dressShoes', 'heels', 'sandals', 'flats'].includes(i.shape) || /suede|satin|silk|canvas/i.test(i.name)).length;
    const repeat = avoid ? o.items.filter((i) => avoid.has(i.id) && i.category !== 'shoes' && i.category !== 'outerwear').length : 0;
    const turn = o.items.reduce((s, i) => s + mood(i) * (i.category === 'accessory' ? 0.05 : i.category === 'outerwear' ? 0.16 : 0.09), 0) - o.items.length * 0.04;
    return o.score + turn - 0.03 * worn - 0.08 * recent - 0.12 * repeat + w;
  };
  const last = shown[shown.length - 1];
  const main = (o: ScoredOutfit) => o.items.filter((i) => i.category !== 'shoes' && i.category !== 'accessory').map((i) => i.id);
  // The next idea should look different at a glance, not swap one beanie for a bag.
  const alike = (o: ScoredOutfit, x?: ScoredOutfit) => !!x && main(o).every((id) => x.items.some((i) => i.id === id));
  // Tops are what people notice, so yesterday's top rests a day as well.
  const top = (o: ScoredOutfit) => o.items.find((i) => i.category === 'top' || i.category === 'dress')?.id;
  const same = (o: ScoredOutfit) => (alike(o, last) ? 0.25 : 0) + before.reduce((s, x, n) => s + (alike(o, x) ? 0.12 * (n + 1) : 0) + (top(o) === top(x) ? 0.03 * (n + 1) : 0), 0);
  const seen = new Set(shown.map((o) => o.key));
  const fresh = pool.filter((o) => !seen.has(o.key));
  const left = fresh.length ? fresh : pool.filter((o) => o.key !== last?.key);
  const best = (left.length ? left : pool).sort((a, b) => rank(b) - same(b) - rank(a) + same(a))[0];
  return best && { ...best, items: best.items.map((i) => mine.get(i.id) ?? i) };
}

/** Pieces you own that are basically the same thing: same type, same or very close color. */
export function similarOwned(item: Item, wardrobe: Item[]): Item[] {
  const a = hexToHsl(item.color);
  return wardrobe.filter((w) => {
    if (w.id === item.id || w.shape !== item.shape) return false;
    if (colorName(w.color) === colorName(item.color)) return true;
    const b = hexToHsl(w.color);
    let dh = Math.abs(a.h - b.h);
    if (dh > 180) dh = 360 - dh;
    const greyish = a.s < 0.15 && b.s < 0.15;
    return Math.abs(a.l - b.l) < 0.18 && (greyish || (dh < 18 && Math.abs(a.s - b.s) < 0.25));
  });
}

/** Pieces you own of the same type (any color): "you already have 2 hoodies". */
export function sameKind(item: Item, wardrobe: Item[]): Item[] {
  return wardrobe.filter((w) => w.id !== item.id && w.shape === item.shape);
}

/** "1 piece", "3 pieces". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** What a closet still needs for its first outfit, in words: "a bottom and a pair of shoes". Empty when it has enough. */
/** Whether there is more than one outfit to choose from: with a tee, jeans and one pair of shoes there is nothing to shuffle. */
export function hasChoice(items: Item[]): boolean {
  const n = (c: Item['category']) => items.filter((i) => i.category === c && !i.away).length;
  return (n('top') * n('bottom') + n('dress')) * Math.max(1, n('shoes')) * (1 + n('outerwear')) * (1 + n('accessory')) > 1;
}

export function stillNeeds(items: Item[]): string {
  const has = (c: Item['category']) => items.some((i) => i.category === c);
  const need = [!has('top') && !has('dress') && 'a top', !has('bottom') && !has('dress') && 'a bottom', !has('shoes') && 'a pair of shoes'].filter(Boolean);
  return need.length > 1 ? `${need.slice(0, -1).join(', ')} and ${need[need.length - 1]}` : String(need[0] ?? '');
}
