import type { CSSProperties } from 'react';
import type { Item } from '../types';
import { hexToHsl, hslToHex } from './colors';

/** The outfit's own colors, most colorful first. The panel behind it takes the first. */
export function tint(items: Item[]): CSSProperties {
  const sat = (hex: string) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return Math.max(r, g, b) - Math.min(r, g, b);
  };
  const cs = items.map((i) => i.color).filter((c) => /^#[0-9a-f]{6}/i.test(c)).sort((a, b) => sat(b) - sat(a));
  return { '--c1': cs[0] ?? '#888888', '--c2': cs[1] ?? cs[0] ?? '#888888' } as CSSProperties;
}

/** The board's color: the same paper the panels use, tinted by the outfit's most colorful piece, on screen and in the saved image. */
export function washOf(items: Item[], light: boolean): string {
  const c = hexToHsl((tint(items) as Record<string, string>)['--c1']);
  if (c.s < 0.1) return light ? '#f7efe2' : '#d8cebd';
  return hslToHex({ h: c.h, s: Math.min(c.s, light ? 0.6 : 0.68), l: light ? 0.94 : 0.82 });
}
