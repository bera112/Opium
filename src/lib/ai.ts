import type { Item, SavedOutfit, StyleProfile } from '../types';
import { SHAPES } from '../types';
import { colorName } from './colors';

/**
 * Base URL of the backend (the /api functions). Empty = same origin (web / dev server).
 * The iOS app is served from capacitor://localhost, so build it with VITE_API_BASE set
 * to your deployed backend, e.g. https://opium.vercel.app
 */
export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

export class NotConfigured extends Error {}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new NotConfigured('Could not reach the Opium server.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 503 && data.code === 'not_configured') throw new NotConfigured(data.error);
  if (res.status === 404) throw new NotConfigured('No AI server is running for this app.');
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export interface Capabilities {
  stylist: boolean;
  tryon: boolean;
}

export async function getCapabilities(): Promise<Capabilities> {
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) return { stylist: false, tryon: false };
    return await res.json();
  } catch {
    return { stylist: false, tryon: false };
  }
}

const compact = (i: Item) => ({
  id: i.id,
  name: i.name,
  type: SHAPES[i.shape].label,
  category: i.category,
  color: i.color,
  colorName: colorName(i.color),
  styles: i.styles,
  seasons: i.seasons,
  price: i.price,
  store: i.store,
});

export async function askStylist(args: {
  wardrobe: Item[];
  catalog: Item[];
  wishlist: Item[];
  saved: SavedOutfit[];
  note?: string;
  inspiration?: string[];
}): Promise<StyleProfile> {
  const result = await post<Omit<StyleProfile, 'source' | 'createdAt'>>('/api/stylist', {
    wardrobe: args.wardrobe.map(compact),
    catalog: args.catalog.map(compact),
    wishlist: args.wishlist.map((i) => i.id),
    savedOutfits: args.saved.map((o) => o.itemIds),
    note: args.note?.trim() || undefined,
    inspiration: args.inspiration,
  });
  return { ...result, source: 'ai', createdAt: Date.now() };
}

export async function aiTryOn(personImage: string, garments: { image: string; category: 'tops' | 'bottoms' | 'one-pieces' }[]) {
  return post<{ image: string }>('/api/tryon', { personImage, garments });
}
