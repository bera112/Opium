import type { Item, Season, Style } from '../types';
import { GOOD, generateOutfits, type ScoredOutfit } from './outfits';

export interface PackOptions {
  days: number;
  occasions: Style[];
  season: Season | 'any';
  /** Upper bound on pieces, e.g. for carry-on only. */
  maxPieces?: number;
}

export interface PackPlan {
  pieces: Item[];
  /** One outfit per day, repeating pieces but never the exact same outfit when avoidable. */
  days: ScoredOutfit[];
  /** How many good, different outfits the packed pieces make. */
  combos: number;
}

const fits = (i: Item, o: PackOptions) =>
  (o.season === 'any' || !i.seasons.length || i.seasons.includes(o.season)) && (!o.occasions.length || o.occasions.some((s) => i.styles.includes(s)));

function goodOutfits(pieces: Item[], season: Season | 'any'): ScoredOutfit[] {
  return generateOutfits(pieces, { season, includeAccessories: false, diverse: false, limit: Infinity }).filter((x) => x.score >= GOOD);
}

/**
 * A small capsule for a trip: start from the best outfit, then keep adding the
 * piece that unlocks the most new good outfits, until there's one per day.
 * Packing light beats packing everything, so it stops as soon as that's covered.
 */
export function planTrip(wardrobe: Item[], o: PackOptions): PackPlan | null {
  const pool = wardrobe.filter((i) => i.category !== 'accessory' && fits(i, o));
  const max = o.maxPieces ?? 14;
  const start = generateOutfits(pool, { season: o.season, includeAccessories: false, limit: 1, seed: 3 })[0];
  if (!start) return null;

  const picked = new Map(start.items.map((i) => [i.id, i]));
  let current = goodOutfits([...picked.values()], o.season).length;

  while (current < o.days && picked.size < max) {
    let best: { item: Item; gain: number } | null = null;
    for (const cand of pool) {
      if (picked.has(cand.id)) continue;
      const gain = goodOutfits([...picked.values(), cand], o.season).length - current;
      // Prefer versatile neutrals on ties: cheaper to pack, easier to re-wear.
      if (!best || gain > best.gain) best = { item: cand, gain };
    }
    if (!best || best.gain <= 0) break;
    picked.set(best.item.id, best.item);
    current += best.gain;
  }

  // Keep one accessory that suits most outfits, if there's room.
  const pieces = [...picked.values()];
  const all = goodOutfits(pieces, o.season).sort((a, b) => b.score - a.score);
  const accessory = wardrobe
    .filter((i) => i.category === 'accessory' && fits(i, o))
    .map((a) => ({ a, n: generateOutfits([...pieces, a], { season: o.season, lock: [a], diverse: false, limit: Infinity }).filter((x) => x.score >= GOOD).length }))
    .sort((x, y) => y.n - x.n)[0];
  if (accessory && accessory.n > 0 && pieces.length < max) pieces.push(accessory.a);

  // Day by day: rotate through the best outfits so no piece is worn twice in a row when possible.
  const days: ScoredOutfit[] = [];
  const used = new Set<string>();
  for (let d = 0; d < o.days && all.length; d++) {
    const prev = days[d - 1];
    const fresh = all.filter((x) => !used.has(x.key));
    const pool2 = fresh.length ? fresh : all;
    // Least overlap with yesterday (shoes and outerwear may repeat), then the best score.
    const overlap = (x: ScoredOutfit) =>
      prev ? x.items.filter((i) => i.category !== 'shoes' && i.category !== 'outerwear' && prev.items.some((p) => p.id === i.id)).length : 0;
    const next = [...pool2].sort((a, b) => overlap(a) - overlap(b) || b.score - a.score)[0];
    days.push(next);
    used.add(next.key);
  }
  return { pieces, days, combos: all.length };
}
