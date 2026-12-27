import type { Item } from '../types';
import { isNeutral } from './colors';

export interface Gap {
  /** "a warm coat" */
  say: string;
  /** What would fill it. */
  hit: (i: Item) => boolean;
}

const warm = (i: Item) => i.category === 'outerwear' && ((i.shape === 'coat' && !/trench|rain|linen|duster/i.test(i.name)) || /puffer|parka|wool|shearling|down\b/i.test(i.name));
const smart = (i: Item) => i.styles.includes('smart') || i.styles.includes('formal');

/** What a closet can't do yet, most needed first. Someone who wears dresses doesn't need trousers to dress up. */
export function gapsIn(closet: Item[]): Gap[] {
  const has = (f: (i: Item) => boolean) => closet.some(f);
  const dresses = has((i) => i.category === 'dress');
  const smartDress = has((i) => i.category === 'dress' && smart(i));
  const all: [boolean, Gap][] = [
    [!has((i) => i.category === 'top') && !dresses, { say: 'a few tops', hit: (i) => i.category === 'top' }],
    [!has((i) => i.category === 'bottom') && !dresses, { say: 'a pair of jeans or trousers', hit: (i) => i.category === 'bottom' && i.shape !== 'shorts' }],
    [!has((i) => i.category === 'shoes'), { say: 'shoes', hit: (i) => i.category === 'shoes' }],
    [!has(warm), { say: 'a warm coat', hit: warm }],
    [has((i) => i.category === 'shoes') && !has((i) => i.category === 'shoes' && i.shape !== 'sneakers' && i.shape !== 'sandals' && smart(i)), { say: 'smart shoes', hit: (i) => i.category === 'shoes' && i.shape !== 'sneakers' && smart(i) }],
    [!smartDress && has((i) => i.category === 'bottom') && !has((i) => i.category === 'bottom' && smart(i)), { say: 'dressy trousers', hit: (i) => i.shape === 'trousers' && smart(i) }],
    [!smartDress && has((i) => i.category === 'top') && !has((i) => i.category === 'top' && smart(i)), { say: 'a shirt or a fine sweater', hit: (i) => ['shirt', 'blouse', 'knit'].includes(i.shape) && smart(i) }],
    [has((i) => i.category === 'top') && !has((i) => i.category === 'top' && isNeutral(i.color)), { say: 'a plain neutral top', hit: (i) => i.category === 'top' && isNeutral(i.color) }],
  ];
  return all.filter(([is]) => is).map(([, gap]) => gap);
}
