import type { FindsSettings, Item, SavedOutfit, StyleProfile } from '../types';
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
  finds: boolean;
  tryon: boolean;
}

export async function getCapabilities(): Promise<Capabilities> {
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) return { stylist: false, finds: false, tryon: false };
    return await res.json();
  } catch {
    return { stylist: false, finds: false, tryon: false };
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

// ---------- Live finds ----------

interface RawFind {
  name: string;
  store: string;
  url: string;
  imageUrl?: string;
  price: number | null;
  currency: string;
  shape: Item['shape'];
  color: string;
  styles: Item['styles'];
  why: string;
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Asks the server's web shopper for new pieces and turns them into regular items. */
export async function fetchFinds(args: {
  wardrobe: Item[];
  style?: StyleProfile;
  settings: FindsSettings;
  seen: string[];
  count?: number;
}): Promise<Item[]> {
  const { wardrobe, style, settings } = args;
  const res = await post<{ finds: RawFind[] }>('/api/finds', {
    styleName: style?.styleName,
    keywords: style?.keywords,
    palette: style?.palette.map((p) => p.name),
    wants: style?.lookFor.map((l) => l.name),
    wardrobe: wardrobe.map((i) => `${i.name} (${SHAPES[i.shape].label.toLowerCase()})`),
    maxPrice: settings.maxPrice,
    currency: settings.currency,
    region: settings.region,
    seen: args.seen,
    count: args.count ?? 6,
  });
  const now = Date.now();
  return res.finds.map((f) => ({
    id: `web-${hash(f.url)}`,
    name: f.name,
    shape: f.shape,
    category: SHAPES[f.shape].category,
    color: f.color,
    styles: f.styles.length ? f.styles : ['casual'],
    seasons: [],
    store: f.store,
    price: f.price ?? undefined,
    currency: f.currency || settings.currency,
    url: f.url,
    image: f.imageUrl,
    why: f.why,
    foundAt: now,
    addedAt: now,
  }));
}
