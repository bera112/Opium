import { expect, it } from 'vitest';
import { clearLegGap } from './legs';

/** Trousers 220 × 440: two legs and, when `gap`, a wedge of floor between them. */
const legs = (cloth: number[], floor: number[], gap: boolean) => {
  const width = 220;
  const height = 440;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const between = gap && y > 160 && Math.abs(x - 110) < (y - 160) / 9;
      const c = between ? floor.map((v) => v * 0.85) : cloth;
      const n = ((x * 7 + y * 13) % 11) - 5;
      data.set([c[0] + n, c[1] + n, c[2] + n, 255], (y * width + x) * 4);
    }
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
};
const alpha = (px: ImageData, x: number, y: number) => px.data[(y * px.width + x) * 4 + 3];

it('takes the floor out from between trouser legs', () => {
  const px = legs([214, 204, 182], [168, 124, 84], true);
  expect(clearLegGap(px, [168, 124, 84])).toBe(true);
  expect(alpha(px, 110, 400)).toBe(0);
  expect(alpha(px, 40, 400)).toBe(255);
});

it('leaves trousers without a gap alone', () => {
  const px = legs([60, 60, 64], [130, 132, 138], false);
  expect(clearLegGap(px, [130, 132, 138])).toBe(false);
  expect(alpha(px, 110, 400)).toBe(255);
});
