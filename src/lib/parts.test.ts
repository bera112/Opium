import { expect, it } from 'vitest';
import { boxOf, mainPieces, pairUp, partsOf } from './cutout';

const S = 40;
const mask = (...boxes: [number, number, number, number][]) => {
  const m = new Uint8ClampedArray(S * S);
  for (const [x, y, w, h] of boxes) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) m[j * S + i] = 255;
  return m;
};

it('finds each piece laid out in one photo, and leaves specks out', () => {
  const m = mask([2, 2, 14, 14], [22, 2, 12, 30], [2, 26, 6, 10], [38, 38, 1, 1]);
  const parts = partsOf(m, S);
  expect(parts).toHaveLength(3);
  expect(boxOf(parts[0], S)).toEqual({ x: 22 / S, y: 2 / S, w: 12 / S, h: 30 / S });
  expect(mainPieces(m, S)[38 * S + 38]).toBe(0);
});

it('keeps two shoes together and two shirts apart', () => {
  const boxes = [
    { x: 0.05, y: 0.05, w: 0.4, h: 0.4 },
    { x: 0.55, y: 0.05, w: 0.4, h: 0.4 },
    { x: 0.1, y: 0.7, w: 0.1, h: 0.2 },
    { x: 0.25, y: 0.7, w: 0.1, h: 0.2 },
  ];
  expect(pairUp(boxes, ['other', 'other', 'shoes', 'shoes'])).toEqual([[0], [1], [2, 3]]);
});

it('two pairs of shoes stay two pairs', () => {
  const at = (x: number, y: number) => ({ x, y, w: 0.1, h: 0.2 });
  expect(pairUp([at(0.1, 0.1), at(0.7, 0.1), at(0.25, 0.1), at(0.85, 0.1)], ['shoes', 'shoes', 'shoes', 'shoes'])).toEqual([[0, 2], [1, 3]]);
});
