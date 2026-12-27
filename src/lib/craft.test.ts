import { describe, expect, it } from 'vitest';
import { CATALOG, STARTER_WARDROBE } from './data';
import { generateOutfits, scoreOutfit } from './outfits';
import type { Season } from '../types';

const all = [...STARTER_WARDROBE, ...CATALOG];
const get = (...ids: string[]) => ids.map((n) => all.find((i) => i.name === n) ?? (() => { throw new Error(n); })());
const score = (season: Season, ...names: string[]) => scoreOutfit(get(...names), season).score;

describe('the small rules', () => {
  it('keeps heels away from hoodies and track pants', () => {
    expect(score('spring', 'Mustard heavyweight hoodie', 'Black slim jeans', 'Sand block heels')).toBeLessThan(score('spring', 'Mustard heavyweight hoodie', 'Black slim jeans', 'Grey running sneakers'));
  });
  it('doesn’t reach for a jean jacket with the same jeans', () => {
    const [best] = generateOutfits(STARTER_WARDROBE, { season: 'winter', limit: 1 });
    expect(best.items.filter((i) => /denim|jeans/i.test(i.name)).length).toBeLessThan(2);
  });
  it('matches the belt to the shoes', () => {
    const brown = scoreOutfit(get('Navy knit polo', 'Light-wash relaxed jeans', 'Tan suede loafers', 'Brown leather belt'), 'summer');
    expect(brown.reasons).toContain('Matching brown leather');
    expect(brown.score).toBeGreaterThan(score('summer', 'Navy knit polo', 'Light-wash relaxed jeans', 'Black ballet flats', 'Brown leather belt'));
  });
  it('wears boots, not ballet flats, in winter', () => {
    expect(score('winter', 'Olive bomber jacket', 'Forest merino sweater', 'Brown corduroy trousers', 'Black chelsea boots')).toBeGreaterThan(score('winter', 'Olive bomber jacket', 'Forest merino sweater', 'Brown corduroy trousers', 'Black ballet flats'));
  });
});
