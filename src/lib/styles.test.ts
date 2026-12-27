import { expect, it } from 'vitest';
import type { Item, Shape } from '../types';
import { SHAPES } from '../types';
import { localAnswer, type AssistantContext } from './assistant';
import { generateOutfits } from './outfits';
import { pieceFrom } from './owned';
import { DEFAULT_STYLES, seasonsFor, styled, stylesFor } from './styles';

const closet = (list: [string, Shape, string][]) =>
  list.map(([name, shape, color], n) => styled({ id: `p${n}`, name, shape, color, category: SHAPES[shape].category, styles: [...DEFAULT_STYLES[shape]], seasons: ['spring', 'summer', 'fall', 'winter'], addedAt: n } as Item));
const ask = (q: string, wardrobe: Item[]) => {
  const by = new Map(wardrobe.map((i) => [i.id, i]));
  const ctx: AssistantContext = { wardrobe, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id) => by.get(id), canSearch: false };
  return localAnswer(q, ctx).outfits!.map((o) => o.itemIds.map((id) => by.get(id)!.name));
};

const mixed = closet([['Grey track pants', 'trousers', '#9a9a9a'], ['Black leggings', 'trousers', '#1b1b1b'], ['Running shoes', 'sneakers', '#a9c4e0'], ['White gym tee', 'tee', '#f4f4f0'], ['Black gym shorts', 'shorts', '#1b1b1b'], ['Navy hoodie', 'hoodie', '#22304f'], ['Blue jeans', 'jeans', '#5878a0'], ['White shirt', 'shirt', '#f4f4f0'], ['Brown loafers', 'dressShoes', '#6b4426']]);
const office = closet([['White dress shirt', 'shirt', '#f4f4f0'], ['Navy blazer', 'blazer', '#22304f'], ['Grey trousers', 'trousers', '#9a9a9a'], ['Black oxfords', 'dressShoes', '#1b1b1b'], ['Green polo', 'shirt', '#2f5d3a'], ['Chinos', 'trousers', '#cdb894'], ['White sneakers', 'sneakers', '#f4f4f0']]);

it('reads what a piece is for from its name', () => {
  expect(stylesFor('trousers', 'Black leggings')).toContain('sporty');
  expect(stylesFor('trousers', 'Cargo pants')).not.toContain('smart');
  expect(stylesFor('shirt', 'White dress shirt')).toContain('formal');
  expect(styled({ ...mixed[6], styles: ['smart'] }).styles).toEqual(['smart']);
});

it('never sends leggings to a wedding or an interview when there is something better', () => {
  for (const q of ['wedding', 'job interview', 'date night']) expect(ask(q, mixed)[0]).toEqual(['White shirt', 'Blue jeans', 'Brown loafers']);
});

it('puts on the suit for an interview, and gym clothes for the gym', () => {
  const look = ask('job interview', office)[0];
  for (const name of ['Navy blazer', 'White dress shirt', 'Grey trousers', 'Black oxfords']) expect(look).toContain(name);
  expect(ask('going to the gym', mixed).flat().some((n) => n === 'Blue jeans' || n === 'Brown loafers' || n === 'White shirt')).toBe(false);
});

it('knows when a piece is worn from its name', () => {
  expect(seasonsFor('tee', 'White tee')).toHaveLength(4);
  expect(seasonsFor('shirt', 'Linen shirt')).toEqual(['spring', 'summer']);
  expect(seasonsFor('jacket', 'Black puffer')).toEqual(['fall', 'winter']);
  expect(seasonsFor('coat', 'Trench coat')).not.toContain('summer');
  expect(seasonsFor('shorts')).toEqual(['spring', 'summer']);
});

it('keeps sweaters out of July, crop tops out of January and sports bras at the gym', () => {
  expect(seasonsFor('knit', 'Cream sweater')).not.toContain('summer');
  expect(seasonsFor('knit', 'Light cotton sweater')).toContain('summer');
  expect(seasonsFor('hoodie', 'Grey hoodie')).not.toContain('summer');
  expect(seasonsFor('tee', 'Crop top')).not.toContain('winter');
  const own = ['sports bra', 'black tee', 'mini skirt', 'gym shorts', 'white sneakers'].map((n, k) => pieceFrom(n, `z${k}`)!);
  const names = (o: object) => generateOutfits(own, { season: 'summer', limit: Infinity, diverse: false, ...o }).flatMap((x) => x.items.map((i) => i.name));
  expect(names({})).not.toContain('Sports bra');
  expect(names({ occasion: 'sporty', purposes: ['gym'] })).toContain('Sports bra');
});
