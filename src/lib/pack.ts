import { worn as everyDay } from './styles';
import type { Category, Item, Season, Style } from '../types';
import { GOOD, allYear, generateOutfits, scoreOutfit, type ScoredOutfit } from './outfits';
import { purposeOf, rightFor, type Purpose } from './styles';

export interface PackOptions {
  days: number;
  /** Occasions on the trip. Days take turns: with Smart + Casual, day 1 is smart, day 2 casual… */
  occasions: Style[];
  season: Season | 'any';
  /** Carry-on only: at most 2 pairs of shoes, 1 jacket or coat, and a small total. */
  light?: boolean;
}

export interface PackDay extends ScoredOutfit {
  occasion: Style | 'any';
}

export interface PackPlan {
  pieces: Item[];
  /** One outfit per day, never the exact same outfit twice when avoidable. */
  days: PackDay[];
  /** How many good, different outfits the packed pieces make. */
  combos: number;
}

const inSeason = (i: Item, s: Season | 'any') => s === 'any' || !i.seasons.length || allYear(i) || i.seasons.includes(s);
const suits = (i: Item, o: Style | 'any') => o === 'any' || i.styles.includes(o);

const CAPS_LIGHT: Partial<Record<Category, number>> = { shoes: 2, outerwear: 1 };
const MAX_LIGHT = 8;
const MAX_FULL = 16;

/**
 * A small capsule for a trip. Every day gets its occasion. Start from the best outfit for the
 * first occasion, then keep adding the piece that covers the most still-uncovered days, until
 * every day has its own outfit. Carry-on keeps it tight; checked luggage allows more variety.
 */
const HEAD = ['beanie', 'cap'];
const kindOfExtra = (i: Item) => (HEAD.includes(i.shape) ? 'hat' : i.shape);
/** What a suitcase is better off with, all else equal. */
const handy = (i: Item, season: Season | 'any') =>
  i.shape === 'sunglasses' ? (season === 'summer' || season === 'spring' ? 3 : 0) : i.shape === 'bag' ? 2 : ['beanie', 'scarf', 'gloves'].includes(i.shape) ? (season === 'winter' ? 3 : 1) : 1;

export function planTrip(wardrobe: Item[], o: PackOptions): PackPlan | null {
  const occasions: (Style | 'any')[] = o.occasions.length ? o.occasions : ['any'];
  const dayOcc = Array.from({ length: o.days }, (_, d) => occasions[d % occasions.length]);
  const need = new Map<Style | 'any', number>();
  for (const x of dayOcc) need.set(x, (need.get(x) ?? 0) + 1);
  // With checked luggage, aim for more variety: fewer repeats of each top.
  const target = (x: Style | 'any') => (o.light ? need.get(x)! : Math.ceil(need.get(x)! * 1.5));

  // In season if possible; a winter trip with only summer shoes still needs shoes.
  const heavy = (i: Item) => ['knit', 'hoodie', 'cardigan', 'coat'].includes(i.shape);
  const lighter = o.season === 'summer' && wardrobe.some((i) => (i.category === 'top' && !heavy(i)) || i.category === 'dress');
  // Trunks for a summer trip, ski clothes for a winter one; the rain boots and the wedding dress stay home.
  const comes: Purpose[] = [...(o.season === 'summer' ? (['sun'] as const) : o.season === 'winter' ? (['ski'] as const) : (['sun'] as const)), ...(occasions.includes('sporty') ? (['gym'] as const) : [])];
  const closet = wardrobe;
  const leaves = (i: Item) => !!purposeOf(i) && !comes.includes(purposeOf(i)!);
  const kinds = new Set(wardrobe.filter((i) => !leaves(i)).map((i) => i.category));
  wardrobe = wardrobe.filter((i) => !leaves(i) || (!kinds.has(i.category) && purposeOf(i) !== 'bride'));
  const clothes = wardrobe.filter((i) => i.category !== 'accessory' && !(lighter && heavy(i)));
  const ready = clothes.filter((i) => inSeason(i, o.season));
  const missing = (['shoes', 'top', 'bottom'] as const).filter((c) => !ready.some((i) => i.category === c) && !(c !== 'shoes' && ready.some((i) => i.category === 'dress')));
  const own = [...ready, ...clothes.filter((i) => missing.includes(i.category as 'shoes') && !ready.includes(i))];
  const right = new Map([...need.keys()].map((x) => [x, new Set([...rightFor(own, x), ...(x === 'sporty' && need.get(x)! > 1 ? own.filter((i) => i.shape === 'tee') : [])].map((i) => i.id))]));
  const pool = own.filter((i) => [...right.values()].some((ids) => ids.has(i.id)));
  const complete = (x: ScoredOutfit) => x.items.some((i) => i.category === 'shoes');
  const shod = own.some((i) => i.category === 'shoes');
  const all = (pieces: Item[], x: Style | 'any') =>
    generateOutfits(pieces.filter((i) => right.get(x)!.has(i.id)), { season: o.season, nearSeason: missing.length > 0, purposes: ['wet', 'sun', 'swim', 'ski', 'gym'], includeAccessories: false, diverse: false, limit: Infinity }).filter((y) => !shod || complete(y));
  // Good outfits only, or the best this closet can do.
  const floor = new Map([...need.keys()].map((x) => [x, Math.min(GOOD - 0.04, (all(pool, x)[0]?.score ?? 0) - 0.07)]));
  const outfitsFor = (pieces: Item[], x: Style | 'any', give = 0) => all(pieces, x).filter((y) => y.score >= floor.get(x)! - give);
  const max = o.light ? MAX_LIGHT : MAX_FULL;
  const caps = o.light ? CAPS_LIGHT : {};
  const count = (picked: Map<string, Item>, c: Category) => [...picked.values()].filter((i) => i.category === c).length;

  const start = occasions.map((x) => all(pool, x)[0]).find(Boolean);
  if (!start) return null;
  const picked = new Map(start.items.map((i) => [i.id, i]));

  // One whole outfit for every other occasion too, sharing what's already in the bag where it can.
  for (const x of need.keys()) {
    const those = all(pool, x);
    const fits = those.filter((y) => {
      const next = new Map([...picked, ...y.items.map((i) => [i.id, i] as const)]);
      return next.size <= max && (Object.keys(caps) as Category[]).every((c) => count(next, c) <= caps[c]!);
    });
    const best = fits.filter((y) => y.score >= (fits[0]?.score ?? 0) - 0.08).reduce<ScoredOutfit | undefined>((a, b) => (!a || b.items.filter((i) => !picked.has(i.id)).length < a.items.filter((i) => !picked.has(i.id)).length ? b : a), undefined);
    best?.items.forEach((i) => picked.set(i.id, i));
  }

  /** How well a set of pieces covers the trip: covered days, then total good outfits. */
  const coverage = (pieces: Item[]) => {
    let covered = 0;
    let total = 0;
    for (const [x] of need) {
      const n = outfitsFor(pieces, x).length;
      covered += Math.min(n, target(x));
      total += n;
    }
    return covered * 100 + total;
  };
  const goal = [...need.keys()].reduce((a, x) => a + target(x), 0) * 100;

  // Somewhere hot, the shorts come along even if long trousers would cover every day.
  if (o.season === 'summer') {
    const cool = pool.find((i) => i.shape === 'shorts' && !picked.has(i.id) && outfitsFor([...picked.values(), i], occasions[0]).some((x) => x.items.includes(i)));
    if (cool) picked.set(cool.id, cool);
  }

  let current = coverage([...picked.values()]);
  while (current < goal && picked.size < max) {
    let best: { item: Item; score: number } | null = null;
    for (const cand of pool) {
      if (picked.has(cand.id)) continue;
      const cap = caps[cand.category];
      if (cap != null && count(picked, cand.category) >= cap) continue;
      const score = coverage([...picked.values(), cand]);
      if (!best || score > best.score) best = { item: cand, score };
    }
    if (!best || best.score <= current) break;
    picked.set(best.item.id, best.item);
    current = best.score;
  }

  // Variety: on longer trips, don't wear one top every day. Add tops (or dresses) until
  // there is roughly one for every two days, if the closet and the bag allow it.
  const tops = () => [...picked.values()].filter((i) => i.category === 'top' || i.category === 'dress').length;
  const wantTops = Math.min(o.light ? 3 : 5, Math.ceil(o.days / 2));
  while (tops() < wantTops && picked.size < max) {
    let best: { item: Item; score: number } | null = null;
    for (const cand of pool) {
      if (picked.has(cand.id) || (cand.category !== 'top' && cand.category !== 'dress')) continue;
      const score = coverage([...picked.values(), cand]);
      if (!best || score > best.score) best = { item: cand, score };
    }
    if (!best) break;
    picked.set(best.item.id, best.item);
  }

  // Day by day: each day's occasion, least overlap with yesterday, then the best score.
  const pieces = [...picked.values()];
  const byOcc = new Map([...need.keys()].map((x) => [x, outfitsFor(pieces, x, 0.08)]));
  const days: PackDay[] = [];
  const worn = new Map<string, number>();
  const used = new Set<string>();
  for (let d = 0; d < o.days; d++) {
    const occ = dayOcc[d];
    const options = byOcc.get(occ)!.length ? byOcc.get(occ)! : [...byOcc.values()].flat();
    if (!options.length) break;
    const prev = new Set(days[d - 1]?.items.map((i) => i.id));
    // The same shirt twice in a row is what people notice, then the same outfit again.
    const tired = (x: ScoredOutfit) =>
      x.items.reduce((n, i) => {
        const weight = i.category === 'top' || i.category === 'dress' ? 1 : i.category === 'bottom' ? 0.45 : 0.1;
        return n + weight * ((prev.has(i.id) ? 0.3 : 0) + 0.12 * (worn.get(i.id) ?? 0));
      }, used.has(x.key) ? 0.5 : 0);
    const next = options.reduce((a, b) => (b.score - tired(b) > a.score - tired(a) ? b : a));
    days.push({ ...next, occasion: occ });
    used.add(next.key);
    next.items.forEach((i) => worn.set(i.id, (worn.get(i.id) ?? 0) + 1));
  }

  // Two extras at most, of different kinds, each only on the days it improves.
  const helped = wardrobe
    .filter((i) => i.category === 'accessory' && inSeason(i, o.season))
    .map((a) => ({
      a,
      days: days
        .map((day, n) => ({ n, ok: everyDay(a) || (suits(a, day.occasion) && scoreOutfit([...day.items, a], o.season, day.occasion).score >= day.score - 0.01) }))
        .filter((x) => x.ok)
        .map((x) => x.n),
    }))
    .filter((x) => x.days.length >= Math.ceil(days.length / 2))
    .sort((x, y) => Number(everyDay(y.a)) - Number(everyDay(x.a)) || y.days.length - x.days.length || handy(y.a, o.season) - handy(x.a, o.season));
  const extras: typeof helped = [];
  for (const x of helped) if (extras.length < 2 && !extras.some((e) => kindOfExtra(e.a) === kindOfExtra(x.a)) && (extras.length || pieces.length < max + 1)) extras.push(x);
  for (const x of extras) {
    for (const n of x.days) days[n] = { ...days[n], items: [...days[n].items, x.a] };
    pieces.push(x.a);
  }

  // Only pack what the days actually use.
  const usedIds = new Set(days.flatMap((d) => d.items.map((i) => i.id)));
  const packed = pieces.filter((i) => usedIds.has(i.id));
  // Not part of a day's outfit, but missed when they're home: something to swim in, and a coat for the way there.
  const swim = o.season === 'summer' ? closet.find((i) => purposeOf(i) === 'swim' && !usedIds.has(i.id)) : undefined;
  if (swim) packed.push(swim);
  if (o.season === 'winter' && !packed.some((i) => i.category === 'outerwear' && i.shape !== 'blazer')) {
    const warm = closet.filter((i) => i.category === 'outerwear' && i.shape !== 'blazer' && inSeason(i, 'winter') && !(purposeOf(i) === 'ski' && !occasions.includes('sporty')));
    const coat = warm.find((i) => i.shape === 'coat') ?? warm[0];
    if (coat) packed.push(coat);
  }
  const combos = [...byOcc.values()].reduce((a, list) => a + list.length, 0);
  return { pieces: packed, days, combos };
}
