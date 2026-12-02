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
