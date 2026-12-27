import { expect, it } from 'vitest';
import { localAnswer, type AssistantContext, type AssistantTurn } from './assistant';
import { CATALOG } from './data';
import { dayKey } from './outfits';
import { STARTER } from './store';

const wardrobe = STARTER.wardrobe;
const by = new Map([...CATALOG, ...wardrobe].map((i) => [i.id, i]));
const ctx: AssistantContext = { wardrobe, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id) => by.get(id), canSearch: false };
const talk = (...questions: string[]) => {
  const turns: AssistantTurn[] = [];
  for (const q of questions) turns.push({ role: 'user', content: q, at: 0 } as AssistantTurn, localAnswer(q, ctx, undefined, turns));
  return turns[turns.length - 1];
};
const worn = (t: AssistantTurn, n = 0) => (t.outfits?.[n]?.itemIds ?? []).map((id) => by.get(id)!);

it('a plane is not a plan', () => {
  const t = talk('what do i wear on a plane');
  expect(t.content).not.toMatch(/next 5 days/);
  expect(t.outfits!.length).toBeGreaterThan(0);
});

it('leaves the shorts at home at 60 degrees, and the jeans on a first day at work', () => {
  for (const n of [0, 1, 2]) expect(worn(talk('what to wear in 60 degrees'), n).some((i) => i.shape === 'shorts')).toBe(false);
  expect(worn(talk('first day at a new job')).some((i) => i.shape === 'jeans')).toBe(false);
});

it('plans the day after with a different outfit', () => {
  const first = talk('what should i wear tomorrow');
  const next = talk('what should i wear tomorrow', 'and the day after');
  expect(next.actions?.[0].type).toBe('plan');
  expect(next.outfits![0].itemIds).not.toEqual(first.outfits![0].itemIds);
});

it('compares two pieces with the third one that was named', () => {
  for (const n of [0, 1]) expect(worn(talk('sneakers or boots with chinos'), n).some((i) => /chino/i.test(i.name))).toBe(true);
});

it('answers about the closet itself', () => {
  expect(talk('how many outfits can i make').content).toMatch(/outfits from \d+ pieces/);
  expect(talk('whats my style').content).toMatch(/mostly/);
  expect(talk('what should i buy with 50 dollars').picks!.every((p) => by.get(p.itemId)!.price! <= 50)).toBe(true);
});

it('keeps the thread after a why, and remembers what was worn', () => {
  expect(talk('what should i wear today', 'why this one', 'what else').outfits!.length).toBeGreaterThan(0);
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const wore = [wardrobe[0].id, wardrobe[5].id];
  const mine = { ...ctx, wearLog: [{ day: dayKey(y), itemIds: wore }] };
  expect(localAnswer('what did i wear yesterday', mine).outfits![0].itemIds).toEqual(wore);
  expect(localAnswer(`when did i last wear my ${wardrobe[0].name.toLowerCase()}`, mine).content).toMatch(/^Yesterday/);
  expect(talk('what did i wear yesterday').outfits).toBeUndefined();
});

it('knows sleeves from hems, and a request to add from a request to dress', () => {
  expect(talk('how to roll sleeves').content).toMatch(/elbow/);
  expect(talk('how to cuff jeans').content).toMatch(/ankle/);
  expect(talk('add a red dress').outfits).toBeUndefined();
  expect(talk('i need a black belt').picks).toBeDefined();
  expect(talk('surprise me').outfits!.length).toBeGreaterThan(0);
});
