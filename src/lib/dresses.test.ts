import { expect, it } from 'vitest';
import { localAnswer, type AssistantContext } from './assistant';
import { CATALOG } from './data';
import { generateOutfits, nextLook } from './outfits';

const names = ['silk-blouse', 'puff-blouse', 'camel-cardigan', 'floral-midi', 'black-slip', 'terracotta-dress', 'black-jumpsuit', 'denim-skirt', 'black-midi-skirt', 'light-jeans', 'black-heels', 'nude-heels', 'ballet-flats', 'tan-sandals', 'trench', 'camel-scarf', 'black-tote', 'cream-cable'];
const closet = CATALOG.filter((i) => names.includes(i.id.replace('shop-', '')));
const by = new Map(closet.map((i) => [i.id, i]));
const ctx: AssistantContext = { wardrobe: closet, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id) => by.get(id), canSearch: false };
const first = (q: string) => localAnswer(q, ctx).outfits![0].itemIds.map((id) => by.get(id)!);

it('has the pieces', () => expect(closet).toHaveLength(names.length));

it('wears the colorful dress to a summer wedding', () => {
  for (let n = 0; n < 8; n++) expect(first('What should I wear to a summer wedding?').some((i) => i.id === 'shop-floral-midi')).toBe(true);
});

it('puts a dress in a dress outfit', () => {
  for (let n = 0; n < 8; n++) expect(first('show me a dress outfit').some((i) => i.shape === 'dress')).toBe(true);
});

it('does not put the same skirt on every shuffle', () => {
  const shown: string[][] = [];
  const bases = new Set<string>();
  for (let seed = 1; seed <= 4; seed++) {
    const look = nextLook(generateOutfits(closet, { season: 'winter', seed, limit: 80, diverse: false }), shown)!;
    shown.push(look.items.map((i) => i.id));
    bases.add(look.items.find((i) => i.category === 'bottom' || i.category === 'dress')!.id);
  }
  expect(bases.size).toBeGreaterThanOrEqual(3);
});
