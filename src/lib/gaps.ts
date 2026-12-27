import type { Item, Season } from '../types';
import { isNeutral } from './colors';

export interface Gap {
  /** "a warm coat" */
  say: string;
  /** What would fill it. */
  hit: (i: Item) => boolean;
}

const warm = (i: Item) => i.category === 'outerwear' && i.shape !== 'blazer' && ((i.shape === 'coat' && !/trench|rain|linen|duster/i.test(i.name)) || /puffer|parka|wool|shearling|down\b/i.test(i.name));
const smart = (i: Item) => i.styles.includes('smart') || i.styles.includes('formal');

/** What a closet can't do yet, most needed first. Someone who wears dresses doesn't need trousers to dress up. */
export function gapsIn(closet: Item[], season?: Season): Gap[] {
  const has = (f: (i: Item) => boolean) => closet.some(f);
  // "What am I missing for summer?" is about that season only.
  if (season === 'summer' || season === 'spring') {
    const airy = (i: Item) => i.shape === 'shorts' || i.shape === 'skirt' || (i.category === 'dress' && !/knit|sweater|velvet/i.test(i.name)) || /linen/i.test(i.name);
    const lightTop = (i: Item) => i.shape === 'tee' || i.shape === 'blouse' || (i.category === 'top' && /linen|polo/i.test(i.name));
    const light: [boolean, Gap][] = [
      [!has(airy), { say: 'shorts or something airy', hit: airy }],
      [!has(lightTop) && !has((i) => i.category === 'dress'), { say: 'a light top', hit: lightTop }],
      [!has((i) => i.shape === 'sandals' || i.shape === 'sneakers'), { say: 'light shoes', hit: (i) => i.shape === 'sandals' || i.shape === 'sneakers' }],
      [!has((i) => i.shape === 'sunglasses' || i.shape === 'cap'), { say: 'a cap or sunglasses', hit: (i) => i.shape === 'sunglasses' || i.shape === 'cap' }],
    ];
    return light.filter(([is]) => is).map(([, gap]) => gap);
  }
  if (season === 'winter') {
    const knit = (i: Item) => ['knit', 'hoodie', 'cardigan'].includes(i.shape);
    const small = (i: Item) => ['scarf', 'beanie', 'gloves'].includes(i.shape);
    const cold: [boolean, Gap][] = [
      [!has(warm), { say: 'a warm coat', hit: warm }],
      [!has((i) => i.shape === 'boots'), { say: 'boots', hit: (i) => i.shape === 'boots' }],
      [!has(knit), { say: 'a warm sweater', hit: knit }],
      [!has(small), { say: 'a scarf or a beanie', hit: small }],
    ];
    return cold.filter(([is]) => is).map(([, gap]) => gap);
  }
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
