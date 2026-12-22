import type { Category } from '../types';

export type Box = { x: number; y: number; w: number; h: number; z: number };

/** Where each slot sits on the 4:5 board, in percent. Depends on which slots are filled. */
export function boardLayout(cats: Set<Category>): Partial<Record<Category, Box>> {
  if (cats.has('dress'))
    return {
      dress: { x: 6, y: 4, w: 50, h: 78, z: 2 },
      outerwear: { x: 52, y: 3, w: 44, h: 46, z: 1 },
      shoes: { x: 50, y: 74, w: 40, h: 22, z: 3 },
      accessory: { x: 58, y: 48, w: 34, h: 24, z: 3 },
    };
  if (cats.has('outerwear'))
    return {
      outerwear: { x: 3, y: 3, w: 50, h: 52, z: 1 },
      top: { x: 48, y: 5, w: 46, h: 40, z: 2 },
      bottom: { x: 10, y: 48, w: 40, h: 50, z: 2 },
      shoes: { x: 50, y: 74, w: 40, h: 22, z: 3 },
      accessory: { x: 58, y: 47, w: 34, h: 25, z: 3 },
    };
  return {
    top: { x: 6, y: 3, w: 54, h: 44, z: 2 },
    bottom: { x: 12, y: 46, w: 42, h: 52, z: 1 },
    shoes: { x: 52, y: 66, w: 40, h: 22, z: 3 },
    accessory: { x: 60, y: 38, w: 34, h: 28, z: 3 },
  };
}

/** The same look on a landscape board: pieces side by side instead of stacked. */
export function wideLayout(cats: Set<Category>): Partial<Record<Category, Box>> {
  if (cats.has('dress'))
    return cats.has('outerwear')
      ? { outerwear: { x: 2, y: 6, w: 36, h: 80, z: 1 }, dress: { x: 34, y: 4, w: 32, h: 92, z: 2 }, shoes: { x: 65, y: 56, w: 32, h: 38, z: 3 }, accessory: { x: 68, y: 8, w: 27, h: 40, z: 3 } }
      : { dress: { x: 12, y: 4, w: 40, h: 92, z: 2 }, shoes: { x: 56, y: 54, w: 36, h: 40, z: 3 }, accessory: { x: 60, y: 8, w: 28, h: 40, z: 3 } };
  if (cats.has('outerwear'))
    return {
      outerwear: { x: 2, y: 5, w: 35, h: 74, z: 1 },
      top: { x: 33, y: 4, w: 32, h: 54, z: 2 },
      bottom: { x: 62, y: 5, w: 20, h: 90, z: 1 },
      shoes: { x: 34, y: 60, w: 28, h: 36, z: 3 },
      accessory: { x: 80, y: 8, w: 18, h: 36, z: 3 },
    };
  return {
    top: { x: 4, y: 8, w: 40, h: 78, z: 2 },
    bottom: { x: 42, y: 4, w: 24, h: 92, z: 1 },
    shoes: { x: 66, y: 55, w: 31, h: 40, z: 3 },
    accessory: { x: 69, y: 8, w: 25, h: 40, z: 3 },
  };
}

/** Where a picked piece goes: the middle of the board, nearly filling it. */
export const SPOTLIGHT: Box = { x: 7, y: 3, w: 86, h: 94, z: 9 };
