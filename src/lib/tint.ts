import type { CSSProperties } from 'react';
import type { Item } from '../types';
import { hexToHsl, hslToHex } from './colors';

/** A soft wash of the outfit's own colors behind its pieces, most colorful first. */
export function tint(items: Item[]): CSSProperties {
  const sat = (hex: string) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return Math.max(r, g, b) - Math.min(r, g, b);
  };
  const cs = items.map((i) => i.color).filter((c) => /^#[0-9a-f]{6}/i.test(c)).sort((a, b) => sat(b) - sat(a));
  return { '--c1': cs[0] ?? '#888888', '--c2': cs[1] ?? cs[0] ?? '#888888' } as CSSProperties;
}

/** The same wash as plain hex colors, so the board on screen and the saved image match. */
export function washOf(items: Item[], light: boolean): [string, string] {
  const t = tint(items) as Record<string, string>;
  const flat = (hex: string) => {
    const c = hexToHsl(hex);
    return hslToHex({ h: c.h, s: Math.min(c.s, light ? 0.45 : 0.32), l: light ? 0.86 : 0.22 });
  };
  return [flat(t['--c1']), flat(t['--c2'])];
}
