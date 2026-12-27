import type { Item } from '../types';
import { outfitKey, scoreOutfit } from './outfits';

/** A score's reason, the way you'd say it. `n` picks one of a few phrasings, the same one for the same outfit. */
const SAY: [RegExp, string[]][] = [
  [/^Cohesive smart/, ['It’s polished all the way through', 'It’s smart without trying too hard', 'It looks dressed up but not stiff']],
  [/^Cohesive formal/, ['It’s properly dressed up', 'Every piece is dressy enough']],
  [/^Cohesive sporty/, ['It’s easy to move in', 'Nothing in it gets in the way']],
  [/^Cohesive street/, ['It has some edge', 'It’s relaxed, with some edge']],
  [/^Cohesive casual/, ['It’s easy to wear all day', 'It’s relaxed without looking lazy', 'It’s simple in a good way']],
  [/^Mostly (.+)/, ['It’s mostly $1']],
  [/^A touch of (.+)/, ['The $1 gives it some life', 'The bit of $1 is what people will notice']],
  [/^(.+) as the statement/, ['The $1 does the talking', 'All eyes go to the $1']],
  [/^Neutral palette/, ['The colors all go together', 'The colors are calm and easy to mix', 'Nothing in it fights for attention']],
  [/^Matching (.+) leather/, ['The $1 leather matches', 'Matching $1 leather ties it together']],
  [/^Shoes echo the (.+)/, ['The shoes pick up the color of the $1', 'The shoes match the $1']],
  [/^Shirt and tie/, ['The tie makes it look planned', 'The tie finishes it']],
  [/^One print: (.+)/, ['The $1 get to stand out', 'The $1 give it some character']],
  [/^Tonal/, ['It’s all shades of one color']],
  [/^Analogous/, ['The colors sit close to each other']],
  [/^Complementary/, ['The colors bring each other out']],
  [/^Layered/, ['It’s layered for the cold']],
  [/^Crisp/, ['The light and dark set each other off']],
];
export function plainly(reason: string, n = 0): string {
  const hit = SAY.find(([re]) => re.test(reason));
  if (!hit) return reason;
  const m = hit[0].exec(reason)!;
  return hit[1][n % hit[1].length].replace('$1', (m[1] ?? '').toLowerCase().replace(/^(forest|sage)$/, '$1 green'));
}
/** The same outfit always gets the same words. */
export const pickOf = (ids: string) => [...ids].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

/** The one thing worth saying about a look, most particular first. */
const TELLING = [/^Shirt and tie/, /^One print/, /^Matching/, /^Shoes echo/, /as the statement/, /^A touch of/, /^Complementary|^Tonal|^Analogous/, /^Crisp/, /^Cohesive/, /^Neutral/];
export function caption(items: Item[]): string {
  const { reasons } = scoreOutfit(items);
  const n = pickOf(outfitKey(items));
  const found = TELLING.map((re) => reasons.find((r) => re.test(r))).find(Boolean);
  return found ? plainly(found, n) : 'A mix worth trying';
}
