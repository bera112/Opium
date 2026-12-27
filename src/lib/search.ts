import type { Item } from '../types';
import { colorName } from './colors';
import { familyOf, meant } from './words';

const SKIP = new Set(['a', 'an', 'the', 'my', 'some', 'for', 'and', 'with', 'in', 'of', 'any']);

const wordsOf = (i: Item) => `${i.name} ${i.brand ?? ''} ${i.store ?? ''} ${colorName(i.color)} ${i.category} ${i.shape} ${i.styles.join(' ')}${i.seasons.length < 4 ? ` ${i.seasons.join(' ')}` : ''}`.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);

/** One wrong, missing, extra or swapped letter. */
export function nearly(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}

/** Pieces for what someone typed: "pants" finds trousers, "swaeter" finds sweaters. Best matches first. */
export function searchItems(list: Item[], q: string, n = Infinity): Item[] {
  const terms = q.toLowerCase().replace(/’/g, "'").replace(/\bgray\b/g, 'grey').split(/[^\p{L}\p{N}']+/u).filter((t) => t && !SKIP.has(t));
  if (!terms.length) return [];
  const kinds = terms.map((t) => (t.length > 2 ? meant(t, []) : undefined));
  const rate = (i: Item): number => {
    const words = wordsOf(i);
    const name = i.name.toLowerCase().split(/[^\p{L}\p{N}']+/u);
    let total = 0;
    for (const [k, t] of terms.entries()) {
      const one = t.length > 3 ? t.replace(/s$/, '') : t;
      const at = name.some((w) => w.startsWith(one)) ? 4 : kinds[k]?.hit(i) || familyOf(t)?.includes(colorName(i.color)) ? 3 : words.some((w) => w.startsWith(one)) ? 2 : t.length > 4 && words.some((w) => nearly(w.replace(/s$/, ''), one)) ? 1 : 0;
      if (!at) return 0;
      total += at;
    }
    return total;
  };
  return list.map((i) => ({ i, r: rate(i) })).filter((x) => x.r).sort((a, b) => b.r - a.r).slice(0, n).map((x) => x.i);
}
