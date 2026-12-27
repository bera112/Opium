import { expect, it } from 'vitest';
import type { AssistantContext } from './assistant';
import { pieceFrom } from './owned';
import { CATALOG } from './data';
import { FIND, photoAnswer, photoFollowUp, seenItem } from './seen';
import type { Item, Shape } from '../types';

const own = 'camel coat, grey sweater, white tee, white shirt, blue jeans, black trousers, beige chinos, brown boots, white sneakers, black loafers'.split(', ').map((n, k) => pieceFrom(n, `s${k}`)!);
const by = new Map([...CATALOG, ...own].map((i) => [i.id, i]));
const ctx = { wardrobe: own, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => by.get(id), canSearch: false } as unknown as AssistantContext;
const see = (...list: [Shape, string][]): Item[] => list.map(([s, color], n) => seenItem({ dataUrl: 'data:,', color, shapes: [s] }, String(n)));

it('dresses you around a piece in a photo', () => {
  const [shirt] = see(['shirt', '#f1c6c6']);
  for (const q of ['what goes with this', FIND, 'can i wear this to dinner']) {
    const a = photoAnswer(q, ctx, [shirt]);
    expect(a.content, q).toMatch(/^Looks like a pink shirt\. /);
    expect(a.outfits?.length, q).toBeGreaterThan(0);
    expect(a.outfits![0].itemIds, q).toContain(shirt.id);
    expect(a.content, q).not.toMatch(/your pink shirt/);
  }
});

it('says whether to buy it', () => {
  expect(photoAnswer('should i buy this', ctx, see(['shirt', '#f1c6c6'])).content).toMatch(/Yes, if you like it/);
  expect(photoAnswer('is this worth it', ctx, see(['tee', '#f4f4f0'])).content).toMatch(/already own something close/);
});

it('rates a whole outfit, and chooses between two', () => {
  const fit = photoAnswer('rate my outfit', ctx, see(['tee', '#e9e9e9'], ['jeans', '#1a3e5f'], ['sneakers', '#e3dbd0']));
  expect(fit.content).toMatch(/^I see a white t-shirt, dark blue jeans and cream sneakers\. /);
  expect(fit.content).toMatch(/outfit|works/i);
  expect(photoAnswer('which one is better', ctx, see(['shirt', '#f1c6c6'], ['shirt', '#a8d048'])).content).toMatch(/I’d go with the/);
});

it('finds something like it, and works with an empty closet', () => {
  expect(photoAnswer('find me something like this', ctx, see(['jacket', '#923332'])).picks?.length).toBeGreaterThan(0);
  expect(photoAnswer('what goes with this', { ...ctx, wardrobe: [] }, see(['tee', '#111111'])).content).toMatch(/Add a few of your clothes/);
});

it('keeps the piece in mind for the next question', () => {
  const seen = see(['shirt', '#f1c6c6']);
  const first = photoAnswer('what goes with this', ctx, seen);
  const h = [{ role: 'user' as const, content: 'what goes with this' }, first];
  const wedding = photoFollowUp('and for work?', ctx, h)!;
  expect(wedding.outfits![0].itemIds).toContain(seen[0].id);
  expect(wedding.content).not.toMatch(/Looks like/);
  const warm = photoFollowUp('something warmer', ctx, h)!;
  expect(warm.outfits![0].itemIds).toContain(seen[0].id);
  expect(photoFollowUp('what should i wear tomorrow', ctx, h)).toBeUndefined();
  expect(photoFollowUp('can i wear it to a funeral', ctx, h)!.content).toMatch(/pink shirt is a bit too relaxed/);
  expect(photoFollowUp('how do i wash it', ctx, h)!.content).toMatch(/cold water/);
  expect(photoFollowUp('how do i wash wool', ctx, h)).toBeUndefined();
});
