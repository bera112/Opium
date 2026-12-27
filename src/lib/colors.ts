export const PALETTE: { name: string; hex: string }[] = [
  { name: 'White', hex: '#f4f4f0' },
  { name: 'Cream', hex: '#efe6d2' },
  { name: 'Beige', hex: '#cdb894' },
  { name: 'Camel', hex: '#b98a55' },
  { name: 'Tan', hex: '#a8743f' },
  { name: 'Brown', hex: '#6b4426' },
  { name: 'Rust', hex: '#b4532a' },
  { name: 'Terracotta', hex: '#c0643f' },
  { name: 'Orange', hex: '#e07b28' },
  { name: 'Red', hex: '#b3282d' },
  { name: 'Burgundy', hex: '#6d2232' },
  { name: 'Pink', hex: '#e8b4c0' },
  { name: 'Lavender', hex: '#b9a7d6' },
  { name: 'Purple', hex: '#6a3a8c' },
  { name: 'Yellow', hex: '#f2d450' },
  { name: 'Mustard', hex: '#d4a12a' },
  { name: 'Olive', hex: '#556b2f' },
  { name: 'Sage', hex: '#a7b89a' },
  { name: 'Forest', hex: '#2f5d3a' },
  { name: 'Green', hex: '#2e8b4f' },
  { name: 'Teal', hex: '#1f7a7a' },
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

/** The same few colors get asked about thousands of times while outfits are scored, so answers are kept. */
function remember<T>(f: (hex: string) => T): (hex: string) => T {
  const kept = new Map<string, T>();
  return (hex) => {
    let v = kept.get(hex);
    if (v === undefined) {
      if (kept.size > 2000) kept.clear();
      kept.set(hex, (v = f(hex)));
    }
    return v;
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}

export const hexToHsl = remember((hex: string): HSL => {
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
});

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
export const isNeutral = remember((hex: string): boolean => {
  const { h, s, l } = hexToHsl(hex);
  if (s < 0.2 || l < 0.16 || l > 0.9) return true;
  if (h >= 195 && h <= 240 && s <= 0.52) return true; // denim, navy, chambray
  if (h >= 18 && h <= 50 && s <= 0.5) return true; // beige, camel, tan, brown
  if (h >= 60 && h <= 110 && s <= 0.45 && l <= 0.5) return true; // olive / khaki
  return false;
});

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

/** CIE Lab: distances here match how different two colors look. */
export function lab(r: number, g: number, b: number): [number, number, number] {
  const lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Real cloth is often duller or darker than the swatch that shares its name. */
const ALSO: [string, string][] = [['Black', '#303030'], ['Brown', '#4a3830'], ['Olive', '#6e6a4e'], ['Olive', '#7d785c'], ['Forest', '#1b322d'], ['Forest', '#373b30'], ['Navy', '#1d2436'], ['Burgundy', '#46101a'], ['Pink', '#c86b7a'], ['Pink', '#f06cae'], ['Pink', '#c2307e'], ['Red', '#dc2a24'], ['Red', '#9b3034'], ['Red', '#8c2022'], ['Burgundy', '#86283a'], ['Burgundy', '#741d23'], ['Rust', '#9c412e'], ['Orange', '#fa8055'], ['Teal', '#46b8b8'], ['Purple', '#5b2a4a'], ['Sage', '#98d8b8'], ['Green', '#0b7a4b'], ['Green', '#a8d048'], ['Cobalt', '#2743b8'], ['Cobalt', '#3f66dc'], ['Grey', '#bbbcc0'], ['Yellow', '#f3e2a0'], ['Brown', '#8b7d6e'], ['Sky blue', '#cae1e6'], ['Sage', '#a1a59d'], ['Sage', '#b4bdb0'], ['Olive', '#868879'], ['Olive', '#6a6c5e']];
const SHADES = [...PALETTE.map((p) => [p.name, p.hex]), ...ALSO].map(([name, hex]) => ({ name, lab: lab(...hexToRgb(hex)) }));
const GREYS = ['White', 'Grey', 'Charcoal', 'Black'];
const hueGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

export const colorName = remember((hex: string): string => {
  const [l, a, b] = lab(...hexToRgb(hex));
  const chroma = Math.hypot(a, b);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  // Near-grey colors get a grey name, never a pastel one (a cool grey isn't lavender),
  // and a dark but clearly colored piece (deep burgundy, dark brown) isn't black.
  // A dusty green has very little color in it, but nobody calls it grey: greys lean warm or cool, never green.
  const dusty = a < -1.4 && b > 2 && l < 85 && l > 14;
  const names = dusty
    ? SHADES.filter((p) => !GREYS.includes(p.name))
    : chroma < 5 && l < 88 ? SHADES.filter((p) => GREYS.includes(p.name)) : chroma > (l < 12 ? 9 : l > 70 ? 8 : 12) ? SHADES.filter((p) => !GREYS.includes(p.name)) : SHADES;
  let best = names[0];
  let bestD = Infinity;
  for (const p of names) {
    const [pl, pa, pb] = p.lab;
    const pc = Math.hypot(pa, pb);
    // Hue counts most: a pale beige is still beige, not pink. It says little about near-greys.
    const turn = chroma > 5 && pc > 5 ? hueGap(hue, (Math.atan2(pb, pa) * 180) / Math.PI) : 0;
    const d = ((l - pl) / 1.4) ** 2 + (chroma - pc) ** 2 + (0.45 * turn * Math.min(1, chroma / 15)) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best.name;
});

/**
 * The color you'd call a garment, from its pixels. Folds, soles and shadows are darker than the
 * cloth and prints are a minority, so: leave the darkest part out, then find the biggest group
 * of pixels that look alike. Undefined when there's nothing to go on.
 */
export function mainColor(data: ArrayLike<number>, skipWhite = false): string | undefined {
  const px: [number, number, number, number, number, number][] = [];
  const step = Math.max(1, Math.floor(data.length / 4 / 12000)) * 4;
  for (let i = 0; i + 3 < data.length; i += step) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (data[i + 3] < 250 || (skipWhite && r > 238 && g > 238 && b > 238)) continue;
    px.push([...lab(r, g, b), r, g, b]);
  }
  if (!px.length) return undefined;
  px.sort((a, b) => a[0] - b[0]);
  const lit = px.slice(Math.floor(px.length * 0.2));
  const groups = new Map<string, typeof px>();
  for (const p of lit) {
    const k = `${Math.round(p[0] / 14)},${Math.round(p[1] / 12)},${Math.round(p[2] / 12)}`;
    const g = groups.get(k);
    if (g) g.push(p);
    else groups.set(k, [p]);
  }
  const seed = [...groups.values()].sort((a, b) => b.length - a.length)[0];
  const mean = (list: typeof px, n: number) => list.reduce((t, p) => t + p[n], 0) / list.length;
  const c = [mean(seed, 0), mean(seed, 1), mean(seed, 2)];
  // Light and shade across the same cloth belong together, so lightness may differ more than hue.
  const same = lit.filter((p) => ((p[0] - c[0]) / 2) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2 < 144);
  return rgbToHex(mean(same, 3), mean(same, 4), mean(same, 5));
}

/** What to call a piece nobody has named yet: "Beige trousers", "Light jeans", "Black loafers". */
/** Jewelry is gold and silver, not mustard and grey. */
export function metalName(hex: string): string {
  const color = colorName(hex);
  return ({ Mustard: 'Gold', Yellow: 'Gold', Tan: 'Gold', Camel: 'Gold', Grey: 'Silver', White: 'Silver', Pink: 'Rose gold' } as Record<string, string>)[color] ?? color;
}

export function pieceName(hex: string, label: string): string {
  const color = colorName(hex);
  const kind = label.toLowerCase().split(' / ')[0];
  if (kind === 'jeans') return ({ 'Sky blue': 'Light jeans', 'Light denim': 'Light jeans', Denim: 'Blue jeans', Indigo: 'Dark blue jeans', Navy: 'Dark blue jeans' } as Record<string, string>)[color] ?? `${color} jeans`;
  if (kind === 'jewelry') return `${metalName(hex)} ${kind}`;
  return `${color} ${kind}`;
}

/** Outline color that stays visible on both very light and very dark garments. */
export function outlineFor(hex: string): string {
  const { l } = hexToHsl(hex);
  return l < 0.25 ? shade(hex, 0.22) : shade(hex, -0.25);
}
