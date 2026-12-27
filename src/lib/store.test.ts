import { describe, expect, it } from 'vitest';
import { chatTitle, EMPTY, mend, reducer, STARTER } from './store';
import { todaysOutfit } from './outfits';

describe('wear tracking', () => {
  it('logs worn pieces and the day', () => {
    const s = reducer(STARTER, { type: 'wearItems', ids: ['own-jeans', 'own-black-tee'], day: '2026-12-02', outfit: true });
    const jeans = s.wardrobe.find((i) => i.id === 'own-jeans')!;
    expect(jeans.worn).toBe(1);
    expect(jeans.lastWorn).toBeGreaterThan(0);
    expect(s.wornToday).toBe('2026-12-02');
  });

  it('logging a different outfit for the same day replaces it, counts included', () => {
    let s = reducer(STARTER, { type: 'wearItems', ids: ['own-jeans', 'own-black-tee'], day: '2026-12-02', outfit: true });
    s = reducer(s, { type: 'wearItems', ids: ['own-jeans', 'own-grey-knit'], day: '2026-12-02', outfit: true });
    const count = (id: string) => s.wardrobe.find((i) => i.id === id)!.worn ?? 0;
    expect(s.wearLog!.find((e) => e.day === '2026-12-02')!.itemIds.sort()).toEqual(['own-grey-knit', 'own-jeans']);
    expect(count('own-jeans')).toBe(1);
    expect(count('own-black-tee')).toBe(0);
    expect(count('own-grey-knit')).toBe(1);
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
    const plan = planTrip(STARTER.wardrobe, { days: 5, occasions: ['casual'], season: 'any', light: true })!;
    expect(plan.days).toHaveLength(5);
    expect(plan.pieces.length).toBeLessThanOrEqual(9);
    expect(plan.pieces.length).toBeLessThan(STARTER.wardrobe.length);
    for (const d of plan.days) for (const i of d.items) expect(plan.pieces.some((p) => p.id === i.id)).toBe(true);
  });

  it('gives smart days smart outfits and packs only what the days use', () => {
    const plan = planTrip(STARTER.wardrobe, { days: 4, occasions: ['smart', 'casual'], season: 'fall', light: true })!;
    expect(plan.days.map((d) => d.occasion)).toEqual(['smart', 'casual', 'smart', 'casual']);
    for (const d of plan.days.filter((x) => x.occasion === 'smart')) for (const i of d.items) expect(i.styles).toContain('smart');
    const used = new Set(plan.days.flatMap((d) => d.items.map((i) => i.id)));
    expect(plan.pieces.every((p) => used.has(p.id))).toBe(true);
    expect(plan.pieces.filter((p) => p.category === 'shoes').length).toBeLessThanOrEqual(2);
  });

  it('carry-on packs no more than checked luggage', () => {
    const light = planTrip(STARTER.wardrobe, { days: 7, occasions: ['casual', 'smart'], season: 'any', light: true })!;
    const full = planTrip(STARTER.wardrobe, { days: 7, occasions: ['casual', 'smart'], season: 'any', light: false })!;
    expect(light.pieces.length).toBeLessThan(full.pieces.length);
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

describe('chat history', () => {
  const q = (content: string, at = 1) => ({ role: 'user' as const, content, at });
  const a = (content: string, at = 2) => ({ role: 'assistant' as const, content, at });

  it('archives the open chat when a new one starts, titled by its first question', () => {
    let s = reducer(EMPTY, { type: 'chat', turns: [q('What should I wear to a wedding in June?'), a('The navy blazer.')] });
    s = reducer(s, { type: 'newChat' });
    expect(s.chat).toEqual([]);
    expect(s.chats).toHaveLength(1);
    expect(s.chats![0].title).toBe('What should I wear to a wedding in June?');
    expect(s.chats![0].at).toBe(2);
  });

  it('does nothing for an empty chat', () => {
    expect(reducer(EMPTY, { type: 'newChat' })).toBe(EMPTY);
  });

  it('opens an old chat and keeps the current one in the history', () => {
    let s = reducer(EMPTY, { type: 'chat', turns: [q('first')] });
    s = reducer(s, { type: 'newChat' });
    s = reducer(s, { type: 'chat', turns: [q('second')] });
    const id = s.chats![0].id;
    s = reducer(s, { type: 'openChat', id });
    expect(s.chat![0].content).toBe('first');
    expect(s.chats!.map((c) => c.title)).toEqual(['second']);
    s = reducer(s, { type: 'deleteChat', id: s.chats![0].id });
    expect(s.chats).toEqual([]);
  });

  it('shortens long titles', () => {
    expect(chatTitle([q('x'.repeat(100))])).toHaveLength(58);
  });
});

describe('a damaged closet', () => {
  it('keeps every whole piece and repairs what it can', () => {
    const [a, b, ...rest] = STARTER.wardrobe;
    const broken = { ...STARTER, wardrobe: [a, null, { id: 'z' }, { id: b.id, shape: b.shape }, ...rest], outfits: undefined, plans: null, wearLog: 'x', wishlist: {}, finds: undefined } as never;
    const s = mend(broken);
    expect(s.wardrobe.map((i) => i.id)).toEqual(STARTER.wardrobe.map((i) => i.id));
    expect(s.wardrobe[1].category).toBe(b.category);
    expect([s.outfits, s.wishlist, s.finds, s.wearLog]).toEqual([[], [], [], []]);
    expect(todaysOutfit(s.wardrobe)).toBeTruthy();
  });
  it('leaves a healthy one exactly as it was', () => {
    const s = mend(STARTER);
    expect(s.wardrobe.every((i, n) => i === STARTER.wardrobe[n])).toBe(true);
    expect(mend(JSON.parse(JSON.stringify(STARTER)))).toEqual(mend(STARTER));
  });
});

it('fills in a day that has passed without touching today', () => {
  const before = { ...STARTER, wornToday: '2026-01-09' };
  const s = reducer(before, { type: 'wearItems', ids: ['own-jeans'], day: '2026-01-05', outfit: true });
  expect(s.wornToday).toBe('2026-01-09');
  expect(s.wearLog!.find((e) => e.day === '2026-01-05')!.itemIds).toEqual(['own-jeans']);
  expect(new Date(s.wardrobe.find((i) => i.id === 'own-jeans')!.lastWorn!).getFullYear()).toBe(2026);
  expect(new Date(s.wardrobe.find((i) => i.id === 'own-jeans')!.lastWorn!).getMonth()).toBe(0);
});

it('starting your own closet keeps your settings and wishlist', async () => {
  const { freshCloset, EMPTY, STARTER } = await import('./store');
  const place = { name: 'Boston', lat: 42, lon: -71 };
  const full = { ...STARTER, wishlist: [STARTER.wardrobe[0]], theme: 'light', weatherPlace: place, currency: 'EUR', aiConsent: 'denied', welcomed: true, plans: { '2026-01-01': ['x'] }, chat: [{ role: 'user', content: 'hi' }] } as never;
  const now = freshCloset(full);
  expect(now).toMatchObject({ wardrobe: [], outfits: [], theme: 'light', weatherPlace: place, currency: 'EUR', aiConsent: 'denied', welcomed: true });
  expect(now.wishlist).toHaveLength(1);
  expect(now.plans).toBeUndefined();
  expect(now.chat).toBeUndefined();
  expect(freshCloset(EMPTY).wardrobe).toEqual([]);
});
