import type { Item, Style } from '../types';
import type { AssistantContext } from './assistant';
import { currentSeason, generateOutfits, warmth, type GenerateOptions, type ScoredOutfit } from './outfits';
import { learnTaste, recommend, type RecPick } from './recommend';
import { offDuty } from './styles';

/** What the screens need from the stylist before anyone asks it anything. The rest of it (lib/brain.ts) loads a moment later. */

export const DRESSY: Record<Style, number> = { formal: 3, smart: 2, casual: 0, street: 0, sporty: -1 };
/** How dressed up one piece is. Something you'd also wear casually (jeans) counts for less. */
export const dressy = (i: Item) => Math.max(...i.styles.map((x) => DRESSY[x]), 0) - (i.styles.some((x) => DRESSY[x] <= 0) ? 1 : 0) - (offDuty(i) ? 1 : 0);
export const dressiness = (o: { items: Item[] }) => o.items.reduce((s, i) => s + dressy(i), 0) / o.items.length;

/** The recommender's view, shared by the assistant and the For you strip. */
export function shopPicks(ctx: Pick<AssistantContext, 'wardrobe' | 'shop' | 'saved' | 'signals' | 'lookup' | 'maxPrice'>, limit = 24): RecPick[] {
  const taste = learnTaste(ctx.wardrobe, ctx.saved, ctx.signals, ctx.lookup);
  return recommend(ctx.shop, ctx.wardrobe, taste, { limit, maxPrice: ctx.maxPrice });
}

/** Different outfits for the coming days, reusing the same pieces as little as the closet allows. */
export function weekOf(pool: Item[], occasion: Style | undefined, seed: number, days: number, w: { warm: number; dress: number } = { warm: 0, dress: 0 }, before: string[] = []): ScoredOutfit[] {
  const season = currentSeason();
  const from = (o: GenerateOptions) => generateOutfits(pool, { limit: 240, seed, diverse: false, ...o });
  let left = from({ occasion: occasion ?? 'any', season });
  if (left.length < days) left = [...left, ...from({ season }), ...from({})];
  // Weak looks (a bare tee in December) only fill in when there aren't enough good ones.
  const most = Math.max(...left.map((o) => o.score));
  const good = left.filter((o) => o.score > most - 0.12);
  if (good.length >= days * 3) left = good;
  if (w.warm && left.length > days * 3) left = [...left].sort((a, b) => w.warm * (warmth(b.items) - warmth(a.items))).slice(0, Math.max(days * 3, Math.floor(left.length / 3)));
  const key = (o: ScoredOutfit) => o.items.map((i) => i.id).sort().join('|');
  const seen = new Set<string>();
  left = left.filter((o) => !seen.has(key(o)) && seen.add(key(o)));
  /** What the days around these already use counts too. */
  const used = new Map<string, number>();
  before.forEach((id) => used.set(id, (used.get(id) ?? 0) + 1));
  const week: ScoredOutfit[] = [];
  // Tops and bottoms are what people notice; shoes and coats can come back.
  const weight = (i: Item) => (i.category === 'top' || i.category === 'dress' ? 30 : i.category === 'bottom' ? 20 : 6);
  while (week.length < days && left.length) {
    const cost = (o: ScoredOutfit) => o.items.reduce((n, i) => n + (used.get(i.id) ?? 0) * weight(i), 0) - o.score - 0.05 * w.warm * warmth(o.items) - 0.2 * w.dress * dressiness(o);
    const next = left.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    week.push(next);
    next.items.forEach((i) => used.set(i.id, (used.get(i.id) ?? 0) + 1));
    left = left.filter((o) => o !== next);
  }
  return week;
}

/** Pieces recognized in a photo someone sent in the chat. They're looked at, not owned. */
export const isSeen = (id: string) => id.startsWith('seen-');

/** What a photo sent without a word is asking. */
export const FIND = 'What is this, and how would I wear it?';
