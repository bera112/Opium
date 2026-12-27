import { expect, it } from 'vitest';
import type { Item, Shape } from '../types';
import { SHAPES } from '../types';
import { gapsIn } from './gaps';
import { STARTER } from './store';
import { DEFAULT_STYLES, styled } from './styles';

const closet = (...list: [string, Shape, string][]) => list.map(([name, shape, color], n) => styled({ id: `p${n}`, name, shape, color, category: SHAPES[shape].category, styles: [...DEFAULT_STYLES[shape]], seasons: [], addedAt: n } as unknown as Item));
const say = (c: Item[]) => gapsIn(c).map((g) => g.say);

it('names what a closet cannot do yet', () => {
  expect(say(closet(['White tee', 'tee', '#f4f4f0'], ['Blue jeans', 'jeans', '#5878a0'], ['White sneakers', 'sneakers', '#f4f4f0']))).toEqual(['a warm coat', 'smart shoes', 'dressy trousers', 'a shirt or a fine sweater']);
  expect(say(closet(['Slip dress', 'dress', '#1b1b1b'], ['Black heels', 'heels', '#1b1b1b'], ['Wool coat', 'coat', '#b98a55']))).toEqual([]);
  expect(say(STARTER.wardrobe)).toEqual([]);
});
