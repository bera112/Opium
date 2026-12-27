import { expect, it } from 'vitest';
import type { Item, Shape } from '../types';
import { SHAPES } from '../types';
import { sits } from './board';
import { pieceName } from './colors';
import { notClothes, shapeIn } from './names';
import { generateOutfits } from './outfits';
import { DEFAULT_STYLES } from './styles';

const piece = (name: string, shape: Shape, color: string): Item => ({ id: name, name, shape, category: SHAPES[shape].category, color, styles: DEFAULT_STYLES[shape], seasons: ['spring', 'summer', 'fall', 'winter'], addedAt: 0 });
const closet = [
  piece('White dress shirt', 'shirt', '#f4f4f0'), piece('Grey tee', 'tee', '#9a9a9a'), piece('Navy trousers', 'trousers', '#22304f'), piece('Olive shorts', 'shorts', '#6b7a3a'), piece('Navy blazer', 'blazer', '#22304f'),
  piece('Black oxfords', 'dressShoes', '#1b1b1b'), piece('White sneakers', 'sneakers', '#f4f4f0'), piece('Burgundy tie', 'tie', '#6d2232'), piece('Black gloves', 'gloves', '#1b1b1b'), piece('Black sunglasses', 'sunglasses', '#1b1b1b'),
];
const has = (o: { items: Item[] }, s: Shape) => o.items.some((i) => i.shape === s);

it('knows the small things by name', () => {
  for (const [name, shape] of [['Silk tie', 'tie'], ['Ray-Bans', 'sunglasses'], ['Casio watch', 'watch'], ['Gold hoop earrings', 'jewelry'], ['Wool mittens', 'gloves']]) expect(shapeIn(name), name).toBe(shape);
  expect(shapeIn('Tie-dye tee')).toBe('tee');
  expect(notClothes('black socks')).toBe('socks');
  expect(pieceName('#d4a12a', 'Jewelry')).toBe('Gold jewelry');
  expect(sits(piece('Gold necklace', 'jewelry', '#d4a12a'))).toBe(false);
  expect(sits(piece('Silver ring', 'jewelry', '#b9bdc2'))).toBe(true);
});

it('wears a tie with a collar, gloves in the cold and sunglasses in the sun', () => {
  const best = (season: 'summer' | 'winter', occasion: 'smart' | 'any') => generateOutfits(closet, { season, occasion, limit: 6 });
  for (const s of ['summer', 'winter'] as const) for (const o of best(s, 'any').filter((x) => x.score > 0.7)) if (has(o, 'tie')) expect(has(o, 'shirt') && !has(o, 'shorts') && !has(o, 'sneakers')).toBe(true);
  expect(best('winter', 'smart').some((o) => has(o, 'tie'))).toBe(true);
  expect(best('summer', 'any').filter((x) => x.score > 0.7).some((o) => has(o, 'gloves'))).toBe(false);
  expect(best('winter', 'any')[0].items.some((i) => i.shape === 'sunglasses')).toBe(false);
});
