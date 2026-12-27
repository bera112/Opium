import type { Item, Season } from '../types';
import { colorName, hexToHsl } from './colors';
import { loudPrint } from './prints';
import { worn } from './styles';

/**
 * The small rules a stylist follows without thinking: which shoes go with what, denim on denim,
 * a belt that matches the shoes. Colors and styles are scored elsewhere; this is the rest.
 */
interface Facts {
  denim: boolean;
  /** Track pants, leggings, running shoes: made for moving. */
  sport: boolean;
  /** Silk, satin, pleats: made for going out. */
  fine: boolean;
  warm: boolean;
  leather?: 'black' | 'brown';
  light: number;
  color: string;
  /** Stripes, checks, flowers: what people see first. */
  print?: string;
}

const kept = new WeakMap<Item, Facts>();
function facts(i: Item): Facts {
  let f = kept.get(i);
  if (f) return f;
  const n = i.name.toLowerCase();
  const { h, s, l } = hexToHsl(i.color);
  const goods = i.category === 'shoes' ? i.shape !== 'sneakers' : i.shape === 'belt' || (i.shape === 'watch' && /leather/.test(n)) || (i.shape === 'bag' && !/canvas|nylon|cotton|straw/.test(n));
  f = {
    denim: i.shape === 'jeans' || /\bdenim\b|\bjean\b/.test(n),
    sport: /track|jogger|sweatpant|legging|running|gym|training/.test(n) || (i.styles.length > 0 && i.styles.every((x) => x === 'sporty')),
    fine: /silk|satin|pleat|slip|sequin|velvet|tailored|wool trouser|evening/.test(n) || (i.styles.length > 0 && i.styles.every((x) => x === 'smart' || x === 'formal')),
    warm: i.shape === 'coat' || /puffer|parka|wool|shearling|down jacket/.test(n),
    leather: !goods ? undefined : l < 0.2 ? 'black' : h >= 10 && h <= 45 && s > 0.2 && l < 0.65 ? 'brown' : undefined,
    light: l,
    color: colorName(i.color),
    print: loudPrint(i.name),
  };
  kept.set(i, f);
  return f;
}

const ON_TOP: Partial<Record<Item['category'], string>> = { top: 'top', outerwear: 'jacket', dress: 'dress', accessory: 'bag' };

export function craft(items: Item[], season?: Season | 'any'): { delta: number; good?: string; clash?: boolean } {
  let delta = 0;
  let good: string | undefined;
  const find = (c: Item['category']) => items.find((i) => i.category === c);
  const shoes = find('shoes');
  const outer = find('outerwear');
  const bottom = find('bottom');
  const top = find('top');
  const dress = find('dress');
  const extra = find('accessory');
  const cold = season === 'winter' || season === 'fall';

  // Denim on denim needs two clearly different washes.
  const denims = items.filter((i) => i.category !== 'accessory' && i.category !== 'shoes' && facts(i).denim);
  if (denims.length > 1) delta -= Math.abs(facts(denims[0]).light - facts(denims[1]).light) < 0.22 ? 0.07 : 0.02;

  if (shoes) {
    const f = facts(shoes);
    const dressy = shoes.shape === 'heels' || shoes.shape === 'dressShoes';
    const under = bottom ?? dress;
    // Heels and loafers don't go with a hoodie or track pants; running shoes don't go with silk or a blazer.
    if (dressy && top?.shape === 'hoodie') delta -= 0.1;
    if (shoes.shape !== 'sneakers' && bottom && facts(bottom).sport) delta -= shoes.shape === 'boots' ? 0.05 : 0.12;
    if (f.sport && ((under && facts(under).fine) || outer?.shape === 'blazer')) delta -= 0.09;
    if (dressy && bottom?.shape === 'shorts') delta -= 0.05;
    // Bare feet and snow.
    if (season === 'winter' && (shoes.shape === 'flats' || shoes.shape === 'heels' || shoes.shape === 'sandals')) delta -= 0.05;
    if (season === 'winter' && shoes.shape === 'boots') delta += 0.015;
    if (season === 'summer' && shoes.shape === 'boots') delta -= 0.06;
    // Leathers that match look planned; a brown belt with black shoes is the classic slip.
    if (extra && f.leather) {
      const l = facts(extra).leather;
      if (l && l !== f.leather) delta -= extra.shape === 'belt' ? 0.07 : 0.02;
      else if (l) (delta += 0.02), (good = `Matching ${l} leather`);
    }
    // Shoes in the color of something higher up tie it together.
    if (!good && f.color !== 'Black') {
      const twin = items.find((i) => i !== shoes && i !== bottom && facts(i).color === f.color);
      if (twin) (delta += 0.02), (good = `Shoes echo the ${twin.category === 'accessory' && twin.shape !== 'bag' ? (/\bhijab/i.test(twin.name) ? 'hijab' : twin.shape) : ON_TOP[twin.category]}`);
    }
  }

  // One print is the star. Two different ones fight; the same one twice is a costume.
  const prints = items.filter((i) => i.shape !== 'tie' && facts(i).print);
  if (prints.length > 1) delta -= 0.09 * (prints.length - 1);
  else if (prints.length === 1 && prints[0].category !== 'shoes') good = `One print: ${facts(prints[0]).print}`;

  // One soft layer under a jacket, not a sweater over a sweater's worth.
  if (outer && top && outer.shape === 'blazer' && top.shape === 'hoodie') delta -= 0.03;
  if (extra?.shape === 'belt' && (dress || top?.shape === 'hoodie')) delta -= 0.05;
  if (extra && !worn(extra) && (extra.shape === 'beanie' || extra?.shape === 'cap') && ((bottom && facts(bottom).fine) || outer?.shape === 'blazer' || (dress && facts(dress).fine) || shoes?.shape === 'heels')) delta -= 0.07;
  if (extra?.shape === 'tie') {
    // A tie needs a collar to sit under, and something dressy around it.
    const collar = top?.shape === 'shirt' && !/polo|flannel|hawaiian|short[- ]sleeve|camp/i.test(top.name);
    if (!collar || !bottom || ['shorts', 'skirt'].includes(bottom.shape)) delta -= 0.4;
    else if (outer?.shape === 'blazer') (delta += 0.05), (good = 'Shirt and tie');
    else delta -= bottom.shape === 'jeans' ? 0.12 : outer?.shape === 'jacket' ? 0.08 : 0.01;
    if (shoes?.shape === 'sneakers' || shoes?.shape === 'sandals') delta -= 0.12;
  }
  if (extra?.shape === 'sunglasses') delta += season === 'summer' ? 0.03 : season === 'spring' ? 0.01 : cold ? -0.1 : -0.02;
  if (extra?.shape === 'gloves') delta += season === 'winter' ? (outer ? -0.01 : -0.1) : season === 'fall' ? -0.04 : -0.3;
  if (extra?.shape === 'jewelry') delta += top?.shape === 'hoodie' || (bottom && facts(bottom).sport) ? -0.08 : dress || top?.shape === 'blouse' ? 0.02 : 0;
  // Labels say "all year" far too easily: a hoodie in July and bare feet in January are still wrong.
  if (season === 'summer') delta -= 0.09 * items.filter((i) => ['knit', 'hoodie', 'cardigan', 'coat', 'beanie', 'scarf'].includes(i.shape) && !worn(i)).length;
  if (season === 'winter') delta -= 0.1 * items.filter((i) => i.shape === 'shorts' || i.shape === 'sandals').length;
  if (season === 'winter' && outer && !facts(outer).warm) delta -= 0.05;
  if (season === 'winter' && dress?.shape === 'jumpsuit' && !outer) delta -= 0.06;
  // Bare arms and legs under a thin jacket aren't winter clothes.
  if (cold && dress && dress.shape === 'dress' && !(outer && facts(outer).warm)) delta -= season === 'winter' ? 0.09 : 0.03;
  return { delta, good, clash: prints.length > 1 };
}
