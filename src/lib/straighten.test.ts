import { expect, it } from 'vitest';
import { leanOf } from './straighten';

/** A tee drawn as numbers: body, two sleeves, leaning by `lean` degrees. */
const tee = (lean: number, oneSleeve = false) => (turn: number) => {
  const n = 96;
  const r = ((lean + turn) * Math.PI) / 180;
  return Float32Array.from({ length: n * n }, (_, i) => {
    const dx = (i % n) - 48;
    const dy = Math.floor(i / n) - 48;
    const x = dx * Math.cos(r) + dy * Math.sin(r);
    const y = -dx * Math.sin(r) + dy * Math.cos(r);
    const body = Math.abs(x) < 14 && Math.abs(y) < 26;
    const sleeve = y > -26 && y < -12 && Math.abs(x) < 30 && (!oneSleeve || x > 0);
    return body || sleeve ? 1 : 0;
  });
};

it('finds how far a piece leans in its photo', () => {
  expect(leanOf(tee(0), 96)).toBe(0);
  expect(Math.abs(leanOf(tee(8), 96) + 8)).toBeLessThanOrEqual(1);
  expect(Math.abs(leanOf(tee(-6), 96) - 6)).toBeLessThanOrEqual(1);
});

it('leaves a lopsided piece alone', () => {
  expect(leanOf(tee(0, true), 96)).toBe(0);
});
