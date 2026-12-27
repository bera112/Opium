import { expect, it } from 'vitest';
import type { Item } from '../types';
import { localAnswer, type AssistantContext } from './assistant';
import { todaysOutfit } from './outfits';
import { STARTER } from './store';

const W = STARTER.wardrobe;
const ctx = { wardrobe: W, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string): Item | undefined => W.find((i) => i.id === id), canSearch: false } as unknown as AssistantContext;
const shapes = (q: string) => (localAnswer(q, ctx).outfits ?? []).flatMap((o) => o.itemIds.map((id) => ctx.lookup(id)!.shape));

it('says so when the piece asked about is not in the closet', () => {
  const a = localAnswer('what goes with an orange tee', ctx);
  expect(a.content).toMatch(/^You don’t own an orange tee yet\. With one, I’d wear your /);
  expect(a.outfits![0].itemIds.every((id) => ctx.lookup(id))).toBe(true);
});

it('does not claim to know what you wear least before anything was logged', () => {
  expect(localAnswer('anything i should donate', ctx).content).toMatch(/^I can’t tell yet/);
});

it('answers small everyday questions', () => {
  for (const q of ['rate my style', 'what colors look good together', 'how do i look taller', 'what do i do with old clothes', 'cold but sunny']) expect(localAnswer(q, ctx).content, q).not.toMatch(/beyond me|can’t see you/);
});

it('never suggests heels or sandals for the rain when other shoes exist', () => {
  expect(shapes('it is raining what do i wear').some((s) => s === 'heels' || s === 'sandals')).toBe(false);
});

it('suggests something different every day of a week', () => {
  const main = (d: number) => todaysOutfit(W, 0, undefined, `2026-01-${String(d).padStart(2, '0')}`)!.items.filter((i) => i.category !== 'shoes' && i.category !== 'accessory').map((i) => i.id).join();
  for (let d = 6; d < 12; d++) expect(main(d)).not.toBe(main(d - 1));
});

it('brings a light coat in winter when there is no warm one', () => {
  const light = W.filter((i) => i.shape !== 'coat').map((i) => (i.category === 'outerwear' ? { ...i, seasons: ['spring' as const, 'fall' as const] } : i));
  const o = todaysOutfit(light, 0, { season: 'winter', needsLayer: true, wet: false }, '2026-01-07')!;
  expect(o.items.some((i) => i.category === 'outerwear')).toBe(true);
  expect(o.items.every((i) => light.includes(i))).toBe(true);
});
