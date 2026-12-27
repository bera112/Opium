import { describe, expect, it } from 'vitest';
import { PALETTE, colorName, hexToRgb, mainColor, pieceName } from './colors';

const pixels = (...parts: [string, number][]) => parts.flatMap(([hex, n]) => Array.from({ length: n }, () => [...hexToRgb(hex), 255]).flat());

describe('color names', () => {
  it('name every swatch after itself', () => {
    for (const p of PALETTE) expect(colorName(p.hex)).toBe(p.name);
  });
  it('call real cloth what a person would', () => {
    const said: [string, string][] = [['#ccc6b4', 'Cream'], ['#d3bba2', 'Beige'], ['#4a3931', 'Brown'], ['#7f795d', 'Olive'], ['#1a2f2c', 'Forest'], ['#343434', 'Black'], ['#55514e', 'Charcoal'], ['#4a050f', 'Burgundy'], ['#e9e9e9', 'White']];
    for (const [hex, name] of said) expect(colorName(hex), hex).toBe(name);
  });
  it('read the cloth, not its folds or a small print', () => {
    expect(colorName(mainColor(pixels(['#6b4426', 600], ['#141010', 180], ['#f4f4f0', 120]))!)).toBe('Brown');
    expect(mainColor([0, 0, 0, 0])).toBeUndefined();
  });
  it('make a natural name', () => {
    expect(pieceName('#b0c8db', 'Jeans')).toBe('Light jeans');
    expect(pieceName('#1b1b1b', 'Loafers / dress shoes')).toBe('Black loafers');
    expect(pieceName('#cdb894', 'Trousers')).toBe('Beige trousers');
  });
});

it('calls bright clothes what people call them', () => {
  const said = { '#6a2c91': 'Purple', '#008080': 'Teal', '#ff8c1a': 'Orange', '#ffe14d': 'Yellow', '#1f9d4d': 'Green', '#ff69b4': 'Pink', '#c86b7a': 'Pink', '#e0201b': 'Red', '#556b2f': 'Olive', '#d4a12a': 'Mustard' };
  for (const [hex, name] of Object.entries(said)) expect(colorName(hex)).toBe(name);
});

it('names the in-between colors the way people do', () => {
  const said: Record<string, string> = { '#2743b8': 'Cobalt', '#4169e1': 'Cobalt', '#c9cacc': 'Grey', '#c4c5c7': 'Grey', '#dcdad6': 'White', '#eceded': 'White', '#8b7d6e': 'Brown', '#f3e2a0': 'Yellow', '#efe6d2': 'Cream', '#6a3a8c': 'Purple', '#1f3b2d': 'Forest', '#1b2340': 'Navy' };
  for (const [hex, name] of Object.entries(said)) expect(colorName(hex), hex).toBe(name);
});

it('calls dusty greens green, and greys grey', () => {
  const said: Record<string, string> = { '#868879': 'Olive', '#a1a59d': 'Sage', '#33342d': 'Forest', '#848484': 'Grey', '#97979b': 'Grey', '#99958f': 'Grey', '#544f4c': 'Charcoal', '#8f9396': 'Grey' };
  for (const [hex, name] of Object.entries(said)) expect(colorName(hex), hex).toBe(name);
});
