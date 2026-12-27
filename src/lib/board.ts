import type { Category, Item } from '../types';

export type Box = { x: number; y: number; w: number; h: number; z: number };

/** Where each slot sits on the 4:5 board, in percent. Depends on which slots are filled. */
export function boardLayout(cats: Set<Category>): Partial<Record<Category, Box>> {
  if (cats.has('dress'))
    return {
      dress: { x: 6, y: 4, w: 50, h: 78, z: 2 },
      outerwear: { x: 52, y: 3, w: 44, h: 46, z: 1 },
      shoes: { x: 55, y: 77, w: 34, h: 18, z: 3 },
      accessory: { x: 58, y: 48, w: 34, h: 24, z: 3 },
    };
  if (cats.has('outerwear'))
    return {
      outerwear: { x: 3, y: 3, w: 50, h: 52, z: 1 },
      top: { x: 48, y: 5, w: 46, h: 40, z: 2 },
      bottom: { x: 10, y: 48, w: 40, h: 50, z: 2 },
      shoes: { x: 55, y: 77, w: 34, h: 18, z: 3 },
      accessory: { x: 58, y: 47, w: 34, h: 25, z: 3 },
    };
  return {
    top: { x: 6, y: 3, w: 54, h: 44, z: 2 },
    bottom: { x: 12, y: 46, w: 42, h: 52, z: 1 },
    shoes: { x: 57, y: 72, w: 34, h: 20, z: 3 },
    accessory: { x: 60, y: 38, w: 34, h: 28, z: 3 },
  };
}

/** Shoes, hats, belts and small things sit on a shelf. Everything else, bags, ties and scarves too, hangs from the rail. */
export const isClutch = (name = '') => /\bclutch|\bpouch\b|\bwallet\b/i.test(name);
/** Rings and earrings lie on the shelf; a necklace hangs from the hook. */
const isSmall = (name = '') => /ear ?ring|\bring|bracelet|bangle|\bcuff|\bstud|\bhoop|anklet|brooch/i.test(name);
export const sits = (i: Pick<Item, 'category' | 'shape'> & { name?: string }) => i.category === 'shoes' || ['cap', 'beanie', 'belt', 'sunglasses', 'watch', 'gloves'].includes(i.shape) || (i.shape === 'jewelry' && isSmall(i.name)) || (i.shape === 'tie' && /\bbow/i.test(i.name ?? '')) || (i.shape === 'bag' && isClutch(i.name));

/** How many extras one look can wear: a tie, a watch and a belt, say. */
export const MOST_EXTRAS = 3;

/** One spot shared side by side. */
const cells = (b: Box, n: number): Box[] => Array.from({ length: n }, (_, k) => ({ ...b, x: b.x + (k * b.w) / n, w: b.w / n }));

/** Where every piece of a flat lay goes, by id. Several extras share their corner. */
export function boardPlaces(items: Item[]): Record<string, Box> {
  const boxes = boardLayout(new Set(items.map((i) => i.category)));
  const extras = items.filter((i) => i.category === 'accessory');
  const spot = boxes.accessory!;
  const shared = extras.length > 1 ? cells({ ...spot, x: 53, w: 45 }, extras.length) : [spot];
  const at = (i: Item) => (i.category === 'accessory' ? (shared[extras.indexOf(i)] ?? spot) : boxes[i.category]);
  return Object.fromEntries(items.flatMap((i): [string, Box][] => (at(i) ? [[i.id, at(i)!]] : [])));
}

export interface Wardrobe {
  boxes: Partial<Record<Category, Box>>;
  /** The same by piece, for looks with several extras. */
  places: Record<string, Box>;
  /** Rails: height, where they start and how far they run, in percent. */
  rails: { y: number; w: number; x?: number }[];
  /** Shelves on the right: the height of their top edge. */
  shelves: number[];
  /** Where the shelves start, in percent. */
  from: number;
}

/** A look put away in a wardrobe: tops on the upper rail, trousers on the lower one, shoes and hats on shelves beside them. */
export function wardrobeLayout(items: Item[]): Wardrobe {
  const of = (c: Category) => items.find((i) => i.category === c);
  const layer = !!of('outerwear');
  const dress = !!of('dress');
  const extras = items.filter((i) => i.category === 'accessory');
  const extra = extras[0];
  const low = extras.filter((i) => sits(i));
  const high = extras.filter((i) => !sits(i));
  const extraSits = low.length > 0;
  // A dress hangs the whole way down, so it gets the bigger half.
  const from = dress ? 57 : 49;
  const boxes: Wardrobe['boxes'] = {
    outerwear: dress ? { x: 57, y: 5, w: 41, h: 40, z: 1 } : { x: 3, y: 5, w: 47, h: 44, z: 1 },
    top: layer ? { x: 51, y: 5, w: 46, h: 40, z: 2 } : { x: 18, y: 5, w: 64, h: 44, z: 2 },
    dress: { x: 2, y: 5, w: 53, h: 90, z: 2 },
    bottom: { x: 4, y: 52, w: 42, h: 46, z: 2 },
    accessory: extra && sits(extra) ? { x: 56, y: 53, w: 34, h: 19, z: 3 } : { x: 56, y: 52, w: 34, h: 25, z: 3 },
    shoes: dress ? { x: 59, y: extra ? 78 : 66, w: 37, h: extra ? 16 : 22, z: 3 } : extra ? { x: 53, y: 78, w: 40, h: 16, z: 3 } : { x: 52, y: 62, w: 42, h: 25, z: 3 },
  };
  // A dress takes the whole drop on the left, so its lower rail would cut across it.
  // Nothing beside it: hang it in the middle, on a rail that runs all the way.
  const alone = !extra && !of('shoes');
  if (alone && !dress) boxes.bottom = { x: 27, y: 52, w: 46, h: 46, z: 2 };
  if (alone && dress && !layer) boxes.dress = { x: 25, y: 5, w: 50, h: 90, z: 2 };
  const hangsLow = high.length > 0;
  const rails: Wardrobe['rails'] = [{ y: 5, w: 100 }];
  if (hangsLow && !dress) rails.push({ y: 52, w: 100 });
  // Under the coat, beside a dress that takes the whole drop.
  else if (hangsLow && layer) rails.push({ y: 50, x: from, w: 100 - from });
  else if (of('bottom')) rails.push({ y: 52, w: alone ? 100 : 47 });
  // Hanging extras on top of standing ones, or beside them when a layer or trousers take the rail above.
  const apart = !!dress && !layer;
  const shelfBox: Box = { x: dress ? 61 : 56, y: 53, w: dress ? 32 : 34, h: 19, z: 3 };
  const hookBox: Box = apart ? { x: 61, y: 5, w: 33, h: 36, z: 3 } : { x: dress ? 61 : 56, y: dress ? 50 : 52, w: 34, h: low.length ? (dress ? 21 : 19) : 25, z: 3 };
  if (extra) boxes.accessory = sits(extra) ? shelfBox : hookBox;
  const wide = (b: Box) => ({ ...b, x: dress ? 58 : 52, w: dress ? 41 : 46 });
  const spots = new Map<Item, Box>();
  const share = (list: Item[], of: (i: Item) => Box) => cells(wide(shelfBox), list.length).forEach((c, k) => spots.set(list[k], list.length > 1 ? { ...of(list[k]), x: c.x, w: c.w } : of(list[k])));
  if (apart) {
    share(high, () => hookBox);
    share(low, () => shelfBox);
  } else share([...high, ...low], (i) => (sits(i) ? shelfBox : hookBox));
  const foot = (b: Box) => b.y + b.h;
  const places = Object.fromEntries(items.flatMap((i): [string, Box][] => (spots.get(i) ?? boxes[i.category] ? [[i.id, (spots.get(i) ?? boxes[i.category])!]] : [])));
  const shelves = [...(extraSits ? [foot(shelfBox)] : []), ...(of('shoes') ? [foot(boxes.shoes!)] : [])];
  return { boxes, places, rails, shelves, from };
}

/** Where a picked piece goes: the middle of the board, nearly filling it. */
export const SPOTLIGHT: Box = { x: 7, y: 3, w: 86, h: 94, z: 9 };
/** The same for something on a shelf: it stands on it. */
export const SPOTLIGHT_SHELF: Box = { x: 12, y: 10, w: 76, h: 72, z: 9 };
