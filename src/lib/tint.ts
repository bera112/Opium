import type { CSSProperties } from 'react';
import type { Item } from '../types';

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
