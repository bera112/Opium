export const PALETTE: { name: string; hex: string }[] = [
  { name: 'White', hex: '#f4f4f0' },
  { name: 'Cream', hex: '#efe6d2' },
  { name: 'Beige', hex: '#cdb894' },
  { name: 'Camel', hex: '#b98a55' },
  { name: 'Tan', hex: '#a8743f' },
  { name: 'Brown', hex: '#6b4426' },
  { name: 'Rust', hex: '#b4532a' },
  { name: 'Terracotta', hex: '#c0643f' },
  { name: 'Red', hex: '#b3282d' },
  { name: 'Burgundy', hex: '#6d2232' },
  { name: 'Pink', hex: '#e8b4c0' },
  { name: 'Lavender', hex: '#b9a7d6' },
  { name: 'Mustard', hex: '#d4a12a' },
  { name: 'Olive', hex: '#556b2f' },
  { name: 'Sage', hex: '#a7b89a' },
  { name: 'Forest', hex: '#2f5d3a' },
  { name: 'Sky blue', hex: '#a9c4e0' },
  { name: 'Light denim', hex: '#8fa9c9' },
  { name: 'Denim', hex: '#5878a0' },
  { name: 'Cobalt', hex: '#2952a3' },
  { name: 'Indigo', hex: '#2f4060' },
  { name: 'Navy', hex: '#22304f' },
  { name: 'Grey', hex: '#9a9a9a' },
  { name: 'Charcoal', hex: '#3d3f43' },
  { name: 'Black', hex: '#1b1b1b' },
];

export interface HSL { h: number; s: number; l: number }

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}

export function hexToHsl(hex: string): HSL {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

export function hslToHex({ h, s, l }: HSL): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

/** Lighten (amt > 0) or darken (amt < 0) a color. */
export function shade(hex: string, amt: number): string {
  const c = hexToHsl(hex);
  return hslToHex({ ...c, l: Math.max(0, Math.min(1, c.l + amt)) });
}

/**
 * Fashion neutrals: greys, black, white, plus the "honorary" neutrals
 * — denim/navy, beige/camel/brown and muted olive.
 */
export function isNeutral(hex: string): boolean {
  const { h, s, l } = hexToHsl(hex);
  if (s < 0.2 || l < 0.16 || l > 0.9) return true;
  if (h >= 195 && h <= 240 && s <= 0.52) return true; // denim, navy, chambray
  if (h >= 18 && h <= 50 && s <= 0.5) return true; // beige, camel, tan, brown
  if (h >= 60 && h <= 110 && s <= 0.45 && l <= 0.5) return true; // olive / khaki
  return false;
}

export type HarmonyKind = 'neutral' | 'monochrome' | 'analogous' | 'complementary' | 'triadic' | 'clash';

export function harmony(a: string, b: string): { score: number; kind: HarmonyKind } {
  const na = isNeutral(a);
  const nb = isNeutral(b);
  if (na && nb) return { score: 0.85, kind: 'neutral' };
  if (na || nb) return { score: 0.9, kind: 'neutral' };
  const ha = hexToHsl(a);
  const hb = hexToHsl(b);
  let d = Math.abs(ha.h - hb.h);
  if (d > 180) d = 360 - d;
  if (d <= 20) return { score: 0.86, kind: 'monochrome' };
  if (d <= 50) return { score: 0.8, kind: 'analogous' };
  if (d >= 150) return { score: 0.82, kind: 'complementary' };
  if (d >= 100) return { score: 0.6, kind: 'triadic' };
  // Two loud colors that are neither close nor opposite tend to fight.
  const loud = ha.s > 0.55 && hb.s > 0.55;
  return { score: loud ? 0.25 : 0.4, kind: 'clash' };
}

export function colorName(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  // Near-grey colors get a grey name, never a pastel one (a cool grey isn't lavender).
  const { s: sat, l } = hexToHsl(hex);
  const grey = (p: { name: string }) => ['White', 'Grey', 'Charcoal', 'Black'].includes(p.name);
  // A dark but clearly colored piece (deep burgundy, dark brown) isn't black.
  const names = sat < 0.12 ? PALETTE.filter(grey) : sat > 0.35 && l > 0.09 && l < 0.5 ? PALETTE.filter((p) => !grey(p)) : PALETTE;
  let best = names[0];
  let bestD = Infinity;
  for (const p of names) {
    const [pr, pg, pb] = hexToRgb(p.hex);
    // Weighted RGB distance — cheap and good enough for naming.
    const d = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best.name;
}

/** Outline color that stays visible on both very light and very dark garments. */
export function outlineFor(hex: string): string {
  const { l } = hexToHsl(hex);
  return l < 0.25 ? shade(hex, 0.22) : shade(hex, -0.25);
}
