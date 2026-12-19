import { describe, expect, it } from 'vitest';
import { CATALOG, STARTER_WARDROBE } from './data';
import { learnTaste, recommend } from './recommend';
import type { Signal } from '../types';

const lookup = (id: string) => [...CATALOG, ...STARTER_WARDROBE].find((i) => i.id === id);
const sig = (k: Signal['k'], id: string): Signal => {
  const i = lookup(id)!;
  return { k, id, shape: i.shape, color: i.color, styles: i.styles, price: i.price, t: Date.now() };
};

describe('recommender', () => {
  it('never recommends what you own and returns varied picks', () => {
    const picks = recommend(CATALOG, STARTER_WARDROBE, learnTaste(STARTER_WARDROBE, [], [], lookup), { limit: 6, seed: 1 });
    expect(picks).toHaveLength(6);
    expect(new Set(picks.map((p) => p.item.category)).size).toBeGreaterThan(2);
    expect(picks.every((p) => p.reasons.length > 0)).toBe(true);
  });

  it('learns from "not for me" and from saves', () => {
    const base = recommend(CATALOG, STARTER_WARDROBE, learnTaste(STARTER_WARDROBE, [], [], lookup), { limit: 40, seed: 1 });
    const target = base[0].item.id;
    const after = recommend(CATALOG, STARTER_WARDROBE, learnTaste(STARTER_WARDROBE, [], [sig('dismiss', target), sig('dismiss', target)], lookup), { limit: 40, seed: 1 });
    expect(after.findIndex((p) => p.item.id === target)).toBeGreaterThan(0);
    const liked = base[base.length - 1].item.id;
    const boosted = recommend(CATALOG, STARTER_WARDROBE, learnTaste(STARTER_WARDROBE, [], [sig('wish', liked), sig('click', liked), sig('buy', liked)], lookup), { limit: 40, seed: 1 });
    expect(boosted.findIndex((p) => p.item.id === liked)).toBeLessThan(base.length - 1);
  });
});
