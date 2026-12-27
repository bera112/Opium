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

export interface Wardrobe {
  boxes: Partial<Record<Category, Box>>;
  /** Rails: height, and how far they run from the left, in percent. */
  rails: { y: number; w: number }[];
  /** Shelves on the right: the height of their top edge. */
  shelves: number[];
}

/** A look put away in a wardrobe: tops on the upper rail, trousers on the lower one, shoes and hats on shelves beside them. */
export function wardrobeLayout(items: Item[]): Wardrobe {
  const of = (c: Category) => items.find((i) => i.category === c);
  const layer = !!of('outerwear');
  const dress = !!of('dress');
  const extra = of('accessory');
  const extraSits = !!extra && sits(extra);
  const boxes: Wardrobe['boxes'] = {
    outerwear: dress ? { x: 49, y: 5, w: 47, h: 43, z: 1 } : { x: 3, y: 5, w: 47, h: 44, z: 1 },
    top: layer ? { x: 51, y: 5, w: 46, h: 40, z: 2 } : { x: 18, y: 5, w: 64, h: 44, z: 2 },
    dress: { x: 3, y: 5, w: 45, h: 90, z: 2 },
    bottom: { x: 4, y: 52, w: 42, h: 46, z: 2 },
    accessory: extraSits ? { x: 56, y: 53, w: 34, h: 19, z: 3 } : { x: 56, y: 52, w: 34, h: 25, z: 3 },
    shoes: extra ? { x: 53, y: 78, w: 40, h: 16, z: 3 } : { x: 52, y: 62, w: 42, h: 25, z: 3 },
  };
  // A dress takes the whole drop on the left, so its lower rail would cut across it.
  // Nothing beside it: hang it in the middle, on a rail that runs all the way.
  const alone = !extra && !of('shoes');
  if (alone && !dress) boxes.bottom = { x: 27, y: 52, w: 46, h: 46, z: 2 };
  if (alone && dress && !layer) boxes.dress = { x: 25, y: 5, w: 50, h: 90, z: 2 };
  const hangsLow = !!extra && !extraSits;
  const rails = [{ y: 5, w: 100 }];
  if (hangsLow && !dress) rails.push({ y: 52, w: 100 });
  else if (of('bottom')) rails.push({ y: 52, w: alone ? 100 : 47 });
  if (hangsLow && dress) boxes.accessory = layer ? { x: 56, y: 50, w: 34, h: 25, z: 3 } : { x: 56, y: 5, w: 34, h: 36, z: 3 };
  const foot = (b: Box) => b.y + b.h;
  const shelves = [...(extraSits ? [foot(boxes.accessory!)] : []), ...(of('shoes') ? [foot(boxes.shoes!)] : [])];
  return { boxes, rails, shelves };
}

/** Where a picked piece goes: the middle of the board, nearly filling it. */
export const SPOTLIGHT: Box = { x: 7, y: 3, w: 86, h: 94, z: 9 };
/** The same for something on a shelf: it stands on it. */
export const SPOTLIGHT_SHELF: Box = { x: 12, y: 10, w: 76, h: 72, z: 9 };
