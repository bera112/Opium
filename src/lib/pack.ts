import type { Category, Item, Season, Style } from '../types';
import { GOOD, generateOutfits, scoreOutfit, type ScoredOutfit } from './outfits';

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

const inSeason = (i: Item, s: Season | 'any') => s === 'any' || !i.seasons.length || i.seasons.includes(s);
const suits = (i: Item, o: Style | 'any') => o === 'any' || i.styles.includes(o);

const CAPS_LIGHT: Partial<Record<Category, number>> = { shoes: 2, outerwear: 1 };
const MAX_LIGHT = 8;
const MAX_FULL = 16;

/** Good outfits made only of pieces that suit the occasion. */
function outfitsFor(pieces: Item[], season: Season | 'any', occasion: Style | 'any'): ScoredOutfit[] {
  const pool = pieces.filter((i) => suits(i, occasion));
  return generateOutfits(pool, { season, occasion, includeAccessories: false, diverse: false, limit: Infinity }).filter((x) => x.score >= GOOD - 0.04);
}

/**
 * A small capsule for a trip. Every day gets its occasion. Start from the best outfit for the
 * first occasion, then keep adding the piece that covers the most still-uncovered days, until
 * every day has its own outfit. Carry-on keeps it tight; checked luggage allows more variety.
 */
export function planTrip(wardrobe: Item[], o: PackOptions): PackPlan | null {
  const occasions: (Style | 'any')[] = o.occasions.length ? o.occasions : ['any'];
  const dayOcc = Array.from({ length: o.days }, (_, d) => occasions[d % occasions.length]);
  const need = new Map<Style | 'any', number>();
  for (const x of dayOcc) need.set(x, (need.get(x) ?? 0) + 1);
  // With checked luggage, aim for more variety: fewer repeats of each top.
  const target = (x: Style | 'any') => (o.light ? need.get(x)! : Math.ceil(need.get(x)! * 1.5));

  const pool = wardrobe.filter((i) => i.category !== 'accessory' && inSeason(i, o.season) && occasions.some((x) => suits(i, x)));
  const max = o.light ? MAX_LIGHT : MAX_FULL;
  const caps = o.light ? CAPS_LIGHT : {};
  const count = (picked: Map<string, Item>, c: Category) => [...picked.values()].filter((i) => i.category === c).length;

  const start = generateOutfits(
    pool.filter((i) => suits(i, occasions[0])),
    { season: o.season, occasion: occasions[0], includeAccessories: false, limit: 1, seed: 3 },
  )[0];
  if (!start) return null;
  const picked = new Map(start.items.map((i) => [i.id, i]));

  /** How well a set of pieces covers the trip: covered days, then total good outfits. */
  const coverage = (pieces: Item[]) => {
    let covered = 0;
    let total = 0;
    for (const [x] of need) {
      const n = outfitsFor(pieces, o.season, x).length;
      covered += Math.min(n, target(x));
      total += n;
    }
    return covered * 100 + total;
  };
  const goal = [...need.keys()].reduce((a, x) => a + target(x), 0) * 100;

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
  const byOcc = new Map([...need.keys()].map((x) => [x, outfitsFor(pieces, o.season, x).sort((a, b) => b.score - a.score)]));
  const days: PackDay[] = [];
  const used = new Set<string>();
  for (let d = 0; d < o.days; d++) {
    const occ = dayOcc[d];
    const all = byOcc.get(occ)!.length ? byOcc.get(occ)! : generateOutfits(pieces, { season: o.season, includeAccessories: false, limit: 6 });
    if (!all.length) break;
    const prev = days[d - 1];
    const fresh = all.filter((x) => !used.has(x.key));
    const options = fresh.length ? fresh : all;
    const overlap = (x: ScoredOutfit) =>
      prev ? x.items.filter((i) => i.category !== 'shoes' && i.category !== 'outerwear' && prev.items.some((p) => p.id === i.id)).length : 0;
    const next = [...options].sort((a, b) => overlap(a) - overlap(b) || b.score - a.score)[0];
    days.push({ ...next, occasion: occ });
    used.add(next.key);
  }

  // One accessory, only if it improves the days it's added to.
  const accessories = wardrobe.filter((i) => i.category === 'accessory' && inSeason(i, o.season));
  let bestAcc: { a: Item; days: number[] } | null = null;
  for (const a of accessories) {
    const helps = days
      .map((day, n) => ({ n, ok: suits(a, day.occasion) && scoreOutfit([...day.items, a], o.season, day.occasion).score >= day.score - 0.01 }))
      .filter((x) => x.ok)
      .map((x) => x.n);
    if (helps.length >= Math.ceil(days.length / 2) && (!bestAcc || helps.length > bestAcc.days.length)) bestAcc = { a, days: helps };
  }
  if (bestAcc && pieces.length < max + 1) {
    for (const n of bestAcc.days) days[n] = { ...days[n], items: [...days[n].items, bestAcc.a] };
    pieces.push(bestAcc.a);
  }

  // Only pack what the days actually use.
  const usedIds = new Set(days.flatMap((d) => d.items.map((i) => i.id)));
  const packed = pieces.filter((i) => usedIds.has(i.id));
  const combos = [...byOcc.values()].reduce((a, list) => a + list.length, 0);
  return { pieces: packed, days, combos };
}
