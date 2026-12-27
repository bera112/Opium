import type { Item, SavedOutfit, Style, StyleProfile } from '../types';
import { SHAPES, STYLES } from '../types';
import { colorName, harmony, hexToHsl, isNeutral } from './colors';
import { countOutfits, generateOutfits, matchStats } from './outfits';

const STYLE_NAMES: Record<string, string> = {
  casual: 'Easygoing casual',
  smart: 'Polished smart-casual',
  formal: 'Tailored classic',
  sporty: 'Sporty off-duty',
  street: 'Relaxed streetwear',
  'casual+smart': 'Smart casual',
  'casual+street': 'Laid-back street casual',
  'formal+smart': 'Sharp tailored',
  'casual+sporty': 'Active casual',
  'smart+street': 'Elevated street',
  'sporty+street': 'Athleisure street',
};

const KEYWORDS: Record<Style, string[]> = {
  casual: ['relaxed', 'everyday', 'comfortable'],
  smart: ['polished', 'put-together', 'versatile'],
  formal: ['tailored', 'sharp', 'classic'],
  sporty: ['athletic', 'functional', 'easy'],
  street: ['urban', 'laid-back', 'statement'],
};

/** Weighted style preferences: saved outfits and wishlist count more than plain ownership. */
export function styleWeights(wardrobe: Item[], wishlist: Item[], saved: SavedOutfit[], lookup: (id: string) => Item | undefined) {
  const w = Object.fromEntries(STYLES.map((s) => [s, 0])) as Record<Style, number>;
  const add = (i: Item | undefined, k: number) => i?.styles.forEach((s) => (w[s] += k / i.styles.length));
  wardrobe.forEach((i) => add(i, 1));
  wishlist.forEach((i) => add(i, 1.5));
  saved.forEach((o) => o.itemIds.forEach((id) => add(lookup(id), 0.75 * (1 + o.worn))));
  const total = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  for (const s of STYLES) w[s] /= total;
  return w;
}

/** A style profile computed entirely on the device: no network, always available. */
export function localStyleProfile(
  wardrobe: Item[],
  wishlist: Item[],
  saved: SavedOutfit[],
  catalog: Item[],
  lookup: (id: string) => Item | undefined,
): StyleProfile {
  const weights = styleWeights(wardrobe, wishlist, saved, lookup);
  const ranked = [...STYLES].sort((a, b) => weights[b] - weights[a]);
  const [s1, s2] = ranked;
  const key = weights[s2] > weights[s1] * 0.6 ? [s1, s2].sort().join('+') : s1;
  const styleName = STYLE_NAMES[key] ?? STYLE_NAMES[s1];

  // Palette: the colors they own most, grouped by name.
  const counts = new Map<string, { hex: string; n: number }>();
  for (const i of [...wardrobe, ...wishlist]) {
    const name = colorName(i.color);
    const e = counts.get(name) ?? { hex: i.color, n: 0 };
    e.n++;
    counts.set(name, e);
  }
  const palette = [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([name, e]) => ({ name, hex: e.hex }));
  const neutralShare = wardrobe.length ? wardrobe.filter((i) => isNeutral(i.color)).length / wardrobe.length : 1;
  const accents = palette.filter((p) => !isNeutral(p.hex));

  const owned = new Set(wardrobe.map((i) => i.id));
  const ownedShapes = new Map<string, number>();
  for (const i of wardrobe) ownedShapes.set(`${i.shape}:${colorName(i.color)}`, (ownedShapes.get(`${i.shape}:${colorName(i.color)}`) ?? 0) + 1);

  // Score catalog pieces: style fit + palette fit + how many outfits they unlock.
  const scored = catalog
    .filter((c) => !owned.has(c.id))
    .map((c) => {
      const fit = c.styles.reduce((s, st) => s + weights[st], 0) / Math.max(1, c.styles.length) / Math.max(...Object.values(weights));
      const pal = palette.length ? Math.max(...palette.map((p) => harmony(p.hex, c.color).score)) : 0.8;
      const stats = matchStats(c, wardrobe);
      // Don't push skirts/dresses on someone whose wardrobe has none (and vice versa it's their call).
      const wearsSkirts = wardrobe.some((i) => i.shape === 'skirt' || i.shape === 'dress');
      if (!wearsSkirts && (c.shape === 'skirt' || c.shape === 'dress')) return { c, score: -1, stats: matchStats(c, []), fit: 0 };
      const dup = ownedShapes.get(`${c.shape}:${colorName(c.color)}`) ? 0.35 : 0;
      const score = 0.45 * fit + 0.2 * pal + 0.35 * Math.min(1, stats.outfits / 30) - dup + (c.category === 'accessory' ? -0.08 : 0);
      return { c, score, stats, fit };
    })
    .sort((a, b) => b.score - a.score);

  const picked: typeof scored = [];
  const perCategory = new Map<string, number>();
  for (const s of scored) {
    if (picked.length >= 6) break;
    if ((perCategory.get(s.c.category) ?? 0) >= 2) continue;
    perCategory.set(s.c.category, (perCategory.get(s.c.category) ?? 0) + 1);
    picked.push(s);
  }
  const recommendations = picked.map(({ c, stats, fit }) => ({
    itemId: c.id,
    reason:
      `${fit > 0.8 ? `Very much your ${styleName.toLowerCase()} style` : 'A little different from your usual style'}. ` +
      `Works with ${stats.partners} of your pieces for ${countOutfits(stats.outfits, 'new outfit')}.`,
  }));

  // Outfit ideas: best looks that include one recommended piece.
  const outfits = picked.slice(0, 3).flatMap(({ c }) => {
    const best = generateOutfits(wardrobe, { lock: [c], limit: 1, seed: 7 })[0];
    return best ? [{ title: `Around the ${c.name.toLowerCase()}`, itemIds: best.items.map((i) => i.id), why: best.reasons.join(' · ') }] : [];
  });

  const have = (cat: string) => wardrobe.some((i) => i.category === cat);
  const lookFor: StyleProfile['lookFor'] = [];
  if (!have('outerwear')) lookFor.push({ name: `${s1 === 'formal' || s1 === 'smart' ? 'wool overcoat' : 'casual jacket'} in a neutral`, why: 'You have no outerwear yet. One layer opens up every cold-weather outfit.' });
  if (accents.length === 0) lookFor.push({ name: `${KEYWORDS[s1][0]} knit in rust or forest green`, why: 'Your palette is all neutrals; one accent color will make outfits feel intentional.' });
  if (!wardrobe.some((i) => i.shape === 'dressShoes' || i.shape === 'boots')) lookFor.push({ name: 'leather boots or loafers', why: 'Smarter shoes instantly upgrade the casual outfits you already have.' });
  if (lookFor.length < 2) lookFor.push({ name: `${SHAPES[picked[0]?.c.shape ?? 'tee'].label.toLowerCase()} in ${accents[0]?.name.toLowerCase() ?? 'navy'}`, why: 'Matches the colors you reach for most.' });

  const darkShare = wardrobe.length ? wardrobe.filter((i) => hexToHsl(i.color).l < 0.3).length / wardrobe.length : 0;
  const tips = [
    neutralShare > 0.75
      ? 'Your closet is a strong neutral base. Add one colored piece per outfit to give it a focal point.'
      : 'You already use color. Keep it to one or two colored pieces per outfit so they don\'t compete.',
    darkShare > 0.5 ? 'Lots of dark pieces: break them up with white sneakers or a light shirt.' : 'Repeat one color between your top and shoes to tie a look together.',
    `Your most-saved style is ${s1}; build around it and borrow from ${s2} for variety.`,
  ];

  return {
    styleName,
    summary: wardrobe.length
      ? `You lean ${s1}${weights[s2] > 0.15 ? ` with a ${s2} edge` : ''}, built on ${palette.slice(0, 3).map((p) => p.name.toLowerCase()).join(', ')}. ${neutralShare > 0.7 ? 'Mostly neutrals, so almost everything mixes.' : 'You are comfortable with color.'}`
      : 'Add some clothes so I can learn your style.',
    keywords: [...new Set([...KEYWORDS[s1], ...KEYWORDS[s2].slice(0, 2), neutralShare > 0.7 ? 'neutral' : 'colorful'])].slice(0, 6),
    palette,
    recommendations,
    outfits,
    lookFor: lookFor.slice(0, 3),
    tips,
    source: 'device',
    createdAt: Date.now(),
  };
}
