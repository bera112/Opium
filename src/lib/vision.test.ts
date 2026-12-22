import { describe, expect, it } from 'vitest';
import { rankShapes } from './vision';
import { mainPieces } from './cutout';
import { cleanCode, newCode, showCode } from './remote';

describe('photo recognition', () => {
  it('shares the kind among its exact types', () => {
    const group = Array(11).fill(0.01);
    group[5] = 0.9; // pants
    const shape = Array(26).fill(0.01);
    shape[25] = 0.5; // trousers
    expect(rankShapes(group, shape).slice(0, 2)).toEqual(['trousers', 'jeans']);
  });
  it('drops specks but keeps both shoes', () => {
    const m = new Uint8ClampedArray(400);
    const box = (x: number, y: number, w: number, h: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) m[j * 20 + i] = 255; };
    box(1, 1, 6, 8);
    box(12, 1, 6, 8);
    box(10, 18, 1, 1);
    const out = mainPieces(m, 20);
    expect(out[1 * 20 + 1]).toBe(255);
    expect(out[1 * 20 + 12]).toBe(255);
    expect(out[18 * 20 + 10]).toBe(0);
  });
});

describe('backup codes', () => {
  it('survive being typed by hand', () => {
    const c = newCode();
    expect(c).toHaveLength(20);
    expect(cleanCode(showCode(c).toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l'))).toBe(c);
    expect(cleanCode('too short')).toBeUndefined();
  });
});
