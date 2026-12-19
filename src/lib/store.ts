import { useEffect, useReducer } from 'react';
import type { BodyProfile, FindsSettings, Item, SavedOutfit, Season, Style, StyleProfile } from '../types';
import { PHOTOS } from './photos';
import { STARTER_WARDROBE } from './data';
import { dayKey } from './outfits';

export interface State {
  wardrobe: Item[];
  /** Shop items you're considering: catalog picks or finds from any store. */
  wishlist: Item[];
  outfits: SavedOutfit[];
  body: BodyProfile;
  style?: StyleProfile;
  /** Live web finds, newest first. */
  finds: Item[];
  findsSettings: FindsSettings;
  /** Every product URL ever shown, so the shopper never repeats itself. */
  findsSeen: string[];
  findsCheckedAt?: number;
  findsViewedAt?: number;
  /** Day (YYYY-MM-DD) the 'today' outfit was logged as worn. */
  wornToday?: string;
  sampleNoticeHidden?: boolean;
  /** What was worn, by day (newest first). */
  wearLog?: { day: string; itemIds: string[] }[];
  /** Permission to send data to AI services (asked before first use, App Store 5.1.2). */
  aiConsent?: 'granted' | 'denied';
  theme?: 'system' | 'light' | 'dark';
  welcomed?: boolean;
  /** Outfits planned for upcoming days: day (YYYY-MM-DD) -> item ids. */
  plans?: Record<string, string[]>;
  /** City for weather-aware outfits (app only; the artifact can't reach weather services). */
  weatherPlace?: { name: string; lat: number; lon: number };
  /** Currency for prices you type and for typical shop prices (defaults from the phone's region). */
  currency?: string;
  /** Show shopping suggestions on the Closet screen. Off = "buy less" mode. */
  shopNudges?: boolean;
  /** The trip you're packing for, kept between visits. */
  pack?: PackState;
}

export interface PackState {
  days: number;
  occasions: Style[];
  season: Season | 'any';
  light: boolean;
  packed: string[];
}

/** Adds pieces to a day's entry in the wear log (one entry per day). `replace` swaps the day's outfit. */
function logWear(log: State['wearLog'], ids: string[], day = dayKey(), replace = false) {
  const list = [...(log ?? [])];
  const at = list.findIndex((e) => e.day === day);
  if (at >= 0) list[at] = { day, itemIds: replace ? [...new Set(ids)] : [...new Set([...list[at].itemIds, ...ids])] };
  else list.unshift({ day, itemIds: [...new Set(ids)] });
  return list.sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 200);
}

export type Action =
  | { type: 'addItem'; item: Item }
  | { type: 'addItems'; items: Item[] }
  | { type: 'updateItem'; item: Item }
  | { type: 'removeItem'; id: string }
  | { type: 'wish'; item: Item }
  | { type: 'unwish'; id: string }
  | { type: 'buy'; item: Item }
  | { type: 'saveOutfit'; outfit: SavedOutfit }
  | { type: 'removeOutfit'; id: string }
  | { type: 'wearOutfit'; id: string }
  | { type: 'replace'; state: State }
  | { type: 'body'; body: Partial<BodyProfile> }
  | { type: 'style'; style: StyleProfile }
  | { type: 'findsAdd'; items: Item[] }
  | { type: 'wearItems'; ids: string[]; day?: string; outfit?: boolean }
  | { type: 'renameOutfit'; id: string; name: string }
  | { type: 'planMany'; plans: Record<string, string[]> }
  | { type: 'pack'; pack: Partial<PackState> }
  | { type: 'restoreItem'; item: Item; index: number }
  | { type: 'hideSampleNotice' }
  | { type: 'setAway'; ids: string[]; away: boolean }
  | { type: 'prefs'; prefs: Partial<Pick<State, 'aiConsent' | 'theme' | 'welcomed' | 'weatherPlace' | 'currency' | 'shopNudges'>> }
  | { type: 'plan'; day: string; itemIds: string[] | null }
  | { type: 'findsChecked' }
  | { type: 'findsViewed' }
  | { type: 'findDismiss'; id: string }
  | { type: 'findsSettings'; settings: Partial<FindsSettings> };

// Storage key kept from the app's first name so existing wardrobes carry over.
const KEY = 'opium.v1';

export const DEFAULT_PACK: PackState = { days: 5, occasions: ['casual'], season: 'any', light: true, packed: [] };

const BODY: BodyProfile = { skin: '#c99a76', build: 'regular' };
const FINDS: FindsSettings = { enabled: true, every: 'day', notify: true, currency: 'USD' };
export const EMPTY: State = { wardrobe: [], wishlist: [], outfits: [], body: BODY, finds: [], findsSettings: FINDS, findsSeen: [] };
export const STARTER: State = { ...EMPTY, wardrobe: STARTER_WARDROBE };

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'addItem':
      return { ...state, wardrobe: [action.item, ...state.wardrobe] };
    case 'addItems':
      return { ...state, wardrobe: [...action.items, ...state.wardrobe] };
    case 'updateItem': {
      const swap = (list: Item[]) => list.map((i) => (i.id === action.item.id ? action.item : i));
      return { ...state, wardrobe: swap(state.wardrobe), wishlist: swap(state.wishlist) };
    }
    case 'removeItem':
      return { ...state, wardrobe: state.wardrobe.filter((i) => i.id !== action.id) };
    case 'wish':
      if (state.wishlist.some((i) => i.id === action.item.id)) return state;
      return { ...state, wishlist: [action.item, ...state.wishlist] };
    case 'unwish':
      return { ...state, wishlist: state.wishlist.filter((i) => i.id !== action.id) };
    case 'buy':
      if (state.wardrobe.some((i) => i.id === action.item.id)) return state;
      return {
        ...state,
        // Keep the same id so saved outfits that used it as a wishlist piece now count as owned.
        wardrobe: [{ ...action.item, addedAt: Date.now() }, ...state.wardrobe],
        wishlist: state.wishlist.filter((i) => i.id !== action.item.id),
      };
    case 'saveOutfit':
      if (state.outfits.some((o) => o.itemIds.slice().sort().join() === action.outfit.itemIds.slice().sort().join())) return state;
      return { ...state, outfits: [action.outfit, ...state.outfits] };
    case 'removeOutfit':
      return { ...state, outfits: state.outfits.filter((o) => o.id !== action.id) };
    case 'wearOutfit': {
      const outfit = state.outfits.find((o) => o.id === action.id);
      if (!outfit) return state;
      const ids = outfit.itemIds.filter((id) => state.wardrobe.some((w) => w.id === id));
      const worn = reducer(state, { type: 'wearItems', ids, outfit: true });
      return { ...worn, outfits: worn.outfits.map((o) => (o.id === action.id ? { ...o, worn: o.worn + 1 } : o)) };
    }
    case 'wearItems': {
      const day = action.day ?? dayKey();
      // Logging a whole outfit for a day replaces what was logged for that day,
      // so the Closet, the Planner and the wear counts always agree.
      const before = new Set(action.outfit ? (state.wearLog?.find((e) => e.day === day)?.itemIds ?? []) : []);
      const ids = new Set(action.ids);
      return {
        ...state,
        wardrobe: state.wardrobe.map((i) => {
          if (ids.has(i.id) && !before.has(i.id)) return { ...i, worn: (i.worn ?? 0) + 1, lastWorn: Date.now() };
          if (!ids.has(i.id) && before.has(i.id)) return { ...i, worn: Math.max(0, (i.worn ?? 1) - 1) };
          return i;
        }),
        wornToday: action.outfit ? day : state.wornToday,
        wearLog: logWear(state.wearLog, action.ids, day, action.outfit),
      };
    }
    case 'renameOutfit':
      return { ...state, outfits: state.outfits.map((o) => (o.id === action.id ? { ...o, name: action.name.trim() || undefined } : o)) };
    case 'planMany':
      return { ...state, plans: { ...(state.plans ?? {}), ...action.plans } };
    case 'pack':
      return { ...state, pack: { ...DEFAULT_PACK, ...state.pack, ...action.pack } };
    case 'restoreItem': {
      if (state.wardrobe.some((i) => i.id === action.item.id)) return state;
      const wardrobe = [...state.wardrobe];
      wardrobe.splice(Math.min(action.index, wardrobe.length), 0, action.item);
      return { ...state, wardrobe };
    }
    case 'prefs':
      return { ...state, ...action.prefs };
    case 'plan': {
      const plans = { ...(state.plans ?? {}) };
      if (action.itemIds?.length) plans[action.day] = action.itemIds;
      else delete plans[action.day];
      return { ...state, plans };
    }
    case 'setAway': {
      const ids = new Set(action.ids);
      return { ...state, wardrobe: state.wardrobe.map((i) => (ids.has(i.id) ? { ...i, away: action.away || undefined } : i)) };
    }
    case 'hideSampleNotice':
      return { ...state, sampleNoticeHidden: true };
    case 'replace':
      return action.state;
    case 'body':
      return { ...state, body: { ...state.body, ...action.body } };
    case 'style':
      return { ...state, style: action.style };
    case 'findsAdd': {
      const known = new Set(state.finds.map((f) => f.id));
      const fresh = action.items.filter((i) => !known.has(i.id));
      return {
        ...state,
        finds: [...fresh, ...state.finds].slice(0, 60),
        findsSeen: [...state.findsSeen, ...fresh.map((f) => f.url!).filter(Boolean)].slice(-500),
        findsCheckedAt: Date.now(),
      };
    }
    case 'findsChecked':
      return { ...state, findsCheckedAt: Date.now() };
    case 'findsViewed':
      return { ...state, findsViewedAt: Date.now() };
    case 'findDismiss':
      return { ...state, finds: state.finds.filter((f) => f.id !== action.id) };
    case 'findsSettings':
      return { ...state, findsSettings: { ...state.findsSettings, ...action.settings } };
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const saved = { ...EMPTY, ...parsed, findsSettings: { ...EMPTY.findsSettings, ...parsed.findsSettings } } as State;
      // Older saves predate the product photos: pick them up for the sample and shop pieces.
      const withPhoto = (i: Item): Item => {
        const photo = PHOTOS[i.id];
        return !i.image && photo ? { ...i, image: photo.url, imageCredit: { name: photo.store, url: photo.page } } : i;
      };
      saved.wardrobe = saved.wardrobe.map(withPhoto);
      saved.wishlist = saved.wishlist.map(withPhoto);
      return saved;
    }
  } catch {
    /* ignore corrupt storage */
  }
  return STARTER;
}

export function useStore() {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Could not save wardrobe (storage full?)', e);
    }
  }, [state]);
  return [state, dispatch] as const;
}
