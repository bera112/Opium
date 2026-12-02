import { describe, expect, it } from 'vitest';
import { reducer, STARTER } from './store';
import { todaysOutfit } from './outfits';

describe('wear tracking', () => {
  it('logs worn pieces and the day', () => {
    const s = reducer(STARTER, { type: 'wearItems', ids: ['own-jeans', 'own-black-tee'], day: '2026-12-02' });
    const jeans = s.wardrobe.find((i) => i.id === 'own-jeans')!;
    expect(jeans.worn).toBe(1);
    expect(jeans.lastWorn).toBeGreaterThan(0);
    expect(s.wornToday).toBe('2026-12-02');
  });

  it('undo puts a removed piece back where it was', () => {
    const item = STARTER.wardrobe[3];
    const removed = reducer(STARTER, { type: 'removeItem', id: item.id });
    const back = reducer(removed, { type: 'restoreItem', item, index: 3 });
    expect(back.wardrobe.map((i) => i.id)).toEqual(STARTER.wardrobe.map((i) => i.id));
  });
});

describe('today', () => {
  it('is stable within a day and avoids pieces worn yesterday', () => {
    const a = todaysOutfit(STARTER.wardrobe)!;
    expect(todaysOutfit(STARTER.wardrobe)!.key).toBe(a.key);
    const worn = reducer(STARTER, { type: 'wearItems', ids: a.items.map((i) => i.id) });
    const next = todaysOutfit(worn.wardrobe)!;
    const overlap = next.items.filter((i) => a.items.some((x) => x.id === i.id)).length;
    expect(overlap).toBeLessThan(a.items.length);
  });
});

import { planTrip } from './pack';

describe('trip packing', () => {
  it('packs fewer pieces than the wardrobe and plans every day', () => {
    const plan = planTrip(STARTER.wardrobe, { days: 5, occasions: ['casual'], season: 'any', maxPieces: 9 })!;
    expect(plan.days).toHaveLength(5);
    expect(plan.pieces.length).toBeLessThanOrEqual(9);
    expect(plan.pieces.length).toBeLessThan(STARTER.wardrobe.length);
    for (const d of plan.days) for (const i of d.items) expect(plan.pieces.some((p) => p.id === i.id)).toBe(true);
  });

  it('keeps a log of what was worn per day', () => {
    let s = reducer(STARTER, { type: 'wearItems', ids: ['own-jeans'], day: '2026-12-01' });
    s = reducer(s, { type: 'wearItems', ids: ['own-black-tee'], day: '2026-12-01' });
    s = reducer(s, { type: 'wearItems', ids: ['own-chinos'], day: '2026-12-02' });
    expect(s.wearLog!.map((e) => e.day)).toEqual(['2026-12-02', '2026-12-01']);
    expect(s.wearLog![1].itemIds).toEqual(['own-jeans', 'own-black-tee']);
  });
});

import { similarOwned } from './outfits';

describe('in the wash & duplicates', () => {
  it('marks pieces away and back', () => {
    const s = reducer(STARTER, { type: 'setAway', ids: ['own-jeans'], away: true });
    expect(s.wardrobe.find((i) => i.id === 'own-jeans')!.away).toBe(true);
    const t = reducer(s, { type: 'setAway', ids: ['own-jeans'], away: false });
    expect(t.wardrobe.find((i) => i.id === 'own-jeans')!.away).toBeUndefined();
  });

  it('spots a near-duplicate but not a different piece', () => {
    const blackTee = { ...STARTER.wardrobe[0], id: 'x', color: '#1d1d1d' };
    const blackTeeOwned = STARTER.wardrobe.find((i) => i.id === 'own-black-tee')!;
    expect(similarOwned(blackTee, STARTER.wardrobe).map((i) => i.id)).toContain(blackTeeOwned.id);
    const pinkTee = { ...blackTee, color: '#e8b4c0' };
    expect(similarOwned(pinkTee, STARTER.wardrobe)).toHaveLength(0);
  });
});

import { dressFor } from './weather';

describe('weather-aware outfit', () => {
  it('adds a layer on a cold rainy day and skips it on a hot one', () => {
    const cold = dressFor({ high: 9, low: 4, code: 61, rainChance: 90, label: 'Rain' });
    expect(cold.needsLayer && cold.wet).toBe(true);
    expect(todaysOutfit(STARTER.wardrobe, 0, cold)!.items.some((i) => i.category === 'outerwear')).toBe(true);
    const hot = dressFor({ high: 31, low: 24, code: 0, rainChance: 0, label: 'Clear' });
    expect(hot.season).toBe('summer');
    expect(todaysOutfit(STARTER.wardrobe, 0, hot)!.items.some((i) => i.category === 'outerwear')).toBe(false);
  });
});
