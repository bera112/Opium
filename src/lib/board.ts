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

/** Rail heights on a hanging look, in percent. A dress needs the full drop, so it gets one rail. */
export const railsFor = (cats: Set<Category>) => (cats.has('dress') || !cats.has('bottom') ? [5] : [5, 52]);

/** The same look hanging from rails: layers and tops above, trousers, extras and shoes below. */
export function hungLayout(cats: Set<Category>): Partial<Record<Category, Box>> {
  if (cats.has('dress')) {
    const layer = cats.has('outerwear');
    return {
      dress: { x: 4, y: 5, w: 44, h: 90, z: 2 },
      outerwear: { x: 49, y: 5, w: 47, h: 45, z: 1 },
      accessory: layer ? { x: 58, y: 48, w: 30, h: 22, z: 3 } : { x: 58, y: 5, w: 32, h: 34, z: 3 },
      shoes: { x: 54, y: 72, w: 38, h: 22, z: 3 },
    };
  }
  const three = cats.has('shoes') && cats.has('accessory') && cats.has('outerwear');
  return {
    outerwear: { x: 3, y: 5, w: 47, h: 44, z: 1 },
    ...(cats.has('outerwear')
      ? { top: { x: 51, y: 5, w: 46, h: 40, z: 2 }, accessory: { x: 37, y: 52, w: 28, h: 30, z: 3 } }
      : { top: cats.has('accessory') ? { x: 4, y: 5, w: 55, h: 44, z: 2 } : { x: 18, y: 5, w: 64, h: 44, z: 2 }, accessory: { x: 62, y: 5, w: 33, h: 34, z: 3 } }),
    bottom: { x: three ? 1 : 7, y: 52, w: three ? 37 : 42, h: 46, z: 2 },
    shoes: three ? { x: 67, y: 52, w: 30, h: 34, z: 3 } : { x: 53, y: 52, w: 40, h: 34, z: 3 },
  };
}

/** Where a picked piece goes: the middle of the board, nearly filling it. */
export const SPOTLIGHT: Box = { x: 7, y: 3, w: 86, h: 94, z: 9 };
