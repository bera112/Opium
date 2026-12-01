import { describe, expect, it } from 'vitest';
import { CATALOG, STARTER_WARDROBE } from './data';
import { generateOutfits, matchStats, scoreOutfit } from './outfits';
import { harmony, isNeutral } from './colors';

const byId = (id: string) => [...STARTER_WARDROBE, ...CATALOG].find((i) => i.id === id)!;

describe('colors', () => {
  it('treats denim, navy, camel and black as neutrals', () => {
    for (const hex of ['#2f4060', '#22304f', '#b98a55', '#1b1b1b', '#f4f4f0']) expect(isNeutral(hex)).toBe(true);
    expect(isNeutral('#b3282d')).toBe(false);
  });
  it('rates clashing brights below complementary pairs', () => {
    expect(harmony('#2952a3', '#d4a12a').score).toBeGreaterThan(harmony('#b3282d', '#2f8f3a').score);
  });
});

describe('outfits', () => {
  it('every outfit is wearable: a base, shoes, at most one per category', () => {
    const fits = generateOutfits(STARTER_WARDROBE, { limit: 50 });
    expect(fits.length).toBeGreaterThan(5);
    for (const o of fits) {
      const cats = o.items.map((i) => i.category);
      expect(new Set(cats).size).toBe(cats.length);
      expect(cats.includes('dress') || (cats.includes('top') && cats.includes('bottom'))).toBe(true);
      expect(cats).toContain('shoes');
    }
  });

  it('respects locked items, occasion and season', () => {
    const lock = [byId('own-camel-coat')];
    const fits = generateOutfits(STARTER_WARDROBE, { lock, season: 'winter', occasion: 'smart' });
    expect(fits.length).toBeGreaterThan(0);
    for (const o of fits) {
      expect(o.items.map((i) => i.id)).toContain('own-camel-coat');
      for (const i of o.items) if (i.id !== 'own-camel-coat') expect(i.styles).toContain('smart');
      expect(o.items.some((i) => i.id === 'own-olive-shorts')).toBe(false);
    }
  });

  it('scores a sporty/formal mix lower than a cohesive look', () => {
    const cohesive = scoreOutfit([byId('own-oxford'), byId('own-chinos'), byId('own-loafers')]);
    const mixed = scoreOutfit([byId('shop-mustard-hoodie'), byId('shop-grey-wool'), byId('shop-runners')]);
    expect(cohesive.score).toBeGreaterThan(mixed.score);
  });

  it('a versatile neutral pairs with more of the wardrobe than a niche piece', () => {
    expect(matchStats(byId('shop-black-denim'), STARTER_WARDROBE).partners).toBeGreaterThan(
      matchStats(byId('shop-terracotta-dress'), STARTER_WARDROBE).partners,
    );
  });
});

describe('seasons', () => {
  it('penalises shorts with a winter coat', () => {
    const ok = scoreOutfit([byId('own-white-tee'), byId('own-olive-shorts'), byId('own-white-sneakers')]);
    const odd = scoreOutfit([byId('own-white-tee'), byId('own-olive-shorts'), byId('own-white-sneakers'), byId('own-camel-coat')]);
    expect(odd.score).toBeLessThan(ok.score - 0.1);
  });
});
