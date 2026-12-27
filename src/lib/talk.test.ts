import { expect, it } from 'vitest';
import { localAnswer, type AssistantContext, type AssistantTurn } from './assistant';
import { CATALOG } from './data';
import { STARTER } from './store';
import { carry } from './talk';

const none = { outfits: false, picks: false };
const by = new Map([...CATALOG, ...STARTER.wardrobe].map((i) => [i.id, i]));
const ctx: AssistantContext = { wardrobe: STARTER.wardrobe, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id) => by.get(id), canSearch: false };
const talk = (...questions: string[]) => {
  const turns: AssistantTurn[] = [];
  for (const q of questions) turns.push({ role: 'user', content: q, at: 0 } as AssistantTurn, localAnswer(q, ctx, undefined, turns));
  return turns[turns.length - 1];
};

it('fills in what a follow-up leaves out', () => {
  expect(carry('and my sweater?', 'How do I wash my jeans?', none)).toBe('how do i wash my sweater');
  expect(carry('what about a blue one', 'do i have a white shirt', none)).toBe('do i have a blue shirt');
  expect(carry('in grey', 'show me hoodies', { outfits: false, picks: true })).toBe('show me grey hoodies');
  expect(carry('cheaper ones', 'show me hoodies under $90', { outfits: false, picks: true, low: 64 })).toBe('show me hoodies under $63');
});

it('leaves whole questions alone', () => {
  for (const q of ['what should i wear today', 'how do i get wine out of my shirt', 'thanks', 'and then?']) expect(carry(q, 'how do i wash my jeans', none)).toBeUndefined();
  expect(carry('no boots', 'what should i wear', { outfits: true, picks: false })).toBeUndefined();
});

it('keeps talking about the pieces it recommended', () => {
  const first = talk('what should i buy').picks!.map((p) => p.itemId);
  const next = talk('what should i buy', 'something else').picks!.map((p) => p.itemId);
  expect(next.length).toBeGreaterThan(0);
  expect(next.some((id) => first.includes(id))).toBe(false);
  expect(talk('what should i buy', 'what would it go with').outfits!.every((o) => o.itemIds.includes(first[0]))).toBe(true);
});

it('saves or plans the outfit that was chosen', () => {
  const shown = talk('what should i wear tomorrow');
  expect(shown.outfits!.length).toBeGreaterThan(1);
  expect(talk('what should i wear tomorrow', 'plan it').actions![0].type).toBe('plan');
  const today: AssistantTurn[] = [{ role: 'user', content: 'what should i wear today', at: 0 } as AssistantTurn, localAnswer('what should i wear today', ctx)];
  expect(localAnswer('i like the second one', ctx, undefined, today).outfits![0].itemIds).toEqual(today[1].outfits![1].itemIds);
  expect(talk('give me 5 outfits').outfits).toHaveLength(5);
});
