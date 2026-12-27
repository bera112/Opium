import { useEffect, useReducer, useRef, useState } from 'react';
import type { BodyProfile, FindsSettings, Item, SavedOutfit, Season, Signal, SignalKind, Style, StyleProfile } from '../types';
import { SHAPES } from '../types';
import { photoFields } from './photos';
import { STARTER_WARDROBE } from './data';
import type { AssistantTurn } from './assistant';
import { currentSeason, dayKey } from './outfits';
import { styled } from './styles';
import { fetchPhotos, fill, keepPhotos, slim } from './photobox';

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
  /** The AI company that consent was given for. */
  aiConsentFor?: 'anthropic' | 'google';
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
  /** What you looked at, saved, opened in a store, skipped or bought: the recommender learns from these. */
  signals?: Signal[];
  /** Picks the server's daily shopper made for you (Supabase), newest first. */
  picks?: Item[];
  picksSeenAt?: number;
  /** The conversation with the assistant, newest last. */
  chat?: AssistantTurn[];
  /** Earlier conversations, newest first. */
  chats?: ChatThread[];
}

export interface ChatThread {
  id: string;
  title: string;
  /** Time of the last message. */
  at: number;
  turns: AssistantTurn[];
}

const CHATS_CAP = 30;

/** A conversation's title: its first question, shortened. */
export function chatTitle(turns: AssistantTurn[]): string {
  const first = turns.find((t) => t.role === 'user');
  const text = (first?.content || 'Photo').replace(/\s+/g, ' ').trim();
  return text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text;
}

/** Moves the open conversation into the history (if it has anything in it). */
function archiveChat(state: State): ChatThread[] {
  const turns = state.chat ?? [];
  const list = state.chats ?? [];
  if (!turns.length) return list;
  const thread: ChatThread = { id: uid('chat'), title: chatTitle(turns), at: turns[turns.length - 1].at ?? Date.now(), turns };
  return [thread, ...list].slice(0, CHATS_CAP);
}

export interface PackState {
  days: number;
  occasions: Style[];
  season: Season | 'any';
  light: boolean;
  packed: string[];
  /** Pieces they said no to in the chat ("no boots"). */
  skip?: string[];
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
  | { type: 'prefs'; prefs: Partial<Pick<State, 'aiConsent' | 'aiConsentFor' | 'theme' | 'welcomed' | 'weatherPlace' | 'currency' | 'shopNudges'>> }
  | { type: 'plan'; day: string; itemIds: string[] | null }
  | { type: 'findsChecked' }
  | { type: 'findsViewed' }
  | { type: 'findDismiss'; id: string }
  | { type: 'findsSettings'; settings: Partial<FindsSettings> }
  | { type: 'signal'; kind: SignalKind; item: Item }
  | { type: 'picks'; items: Item[] }
  | { type: 'picksSeen' }
  | { type: 'chat'; turns: AssistantTurn[] }
  | { type: 'newChat' }
  | { type: 'openChat'; id: string }
  | { type: 'deleteChat'; id: string };

const SIGNAL_CAP = 600;

/** Adds one interaction to the taste history (deduped: one view per piece per hour). */
export function withSignal(state: State, kind: SignalKind, item: Item | undefined): State {
  if (!item) return state;
  const now = Date.now();
  const list = state.signals ?? [];
  if (kind === 'view' && list.some((x) => x.k === 'view' && x.id === item.id && now - x.t < 3600_000)) return state;
  const sig: Signal = { k: kind, id: item.id, shape: item.shape, color: item.color, styles: item.styles, price: item.price, store: item.store, t: now };
  return { ...state, signals: [sig, ...list].slice(0, SIGNAL_CAP) };
}

// Storage key kept from the app's first name so existing wardrobes carry over.
const KEY = 'opium.v1';

export const DEFAULT_PACK: PackState = { days: 5, occasions: ['casual'], season: currentSeason(), light: true, packed: [] };

const BODY: BodyProfile = { skin: '#c99a76', build: 'regular' };
const FINDS: FindsSettings = { enabled: true, every: 'day', notify: true, currency: 'USD' };
export const EMPTY: State = { wardrobe: [], wishlist: [], outfits: [], body: BODY, finds: [], findsSettings: FINDS, findsSeen: [] };
export const STARTER: State = { ...EMPTY, wardrobe: STARTER_WARDROBE };

/** An empty closet with your settings, wishlist and taste still in place: only the clothes and what was made of them go. */
export function freshCloset(state: State): State {
  const { wardrobe: _w, outfits: _o, plans: _p, wearLog: _l, wornToday: _t, chat: _c, chats: _cs, picks: _k, pack: _pk, style: _s, sampleNoticeHidden: _n, ...yours } = state;
  return { ...EMPTY, ...yours, welcomed: true };
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function reducer(state: State, action: Action): State {
  const next = baseReducer(state, action);
  if (next === state) return next;
  switch (action.type) {
    case 'wish':
      return withSignal(next, 'wish', action.item);
    case 'unwish':
      return withSignal(next, 'unwish', state.wishlist.find((i) => i.id === action.id));
    case 'buy':
      return withSignal(next, 'buy', action.item);
    case 'findDismiss':
      return withSignal(next, 'dismiss', state.finds.find((i) => i.id === action.id) ?? state.picks?.find((i) => i.id === action.id));
    default:
      return next;
  }
}

function baseReducer(state: State, action: Action): State {
  switch (action.type) {
    case 'addItem':
      return { ...state, wardrobe: [styled(action.item), ...state.wardrobe] };
    case 'addItems':
      return { ...state, wardrobe: [...action.items.map(styled), ...state.wardrobe] };
    case 'updateItem': {
      const swap = (list: Item[]) => list.map((i) => (i.id === action.item.id ? (i.name !== action.item.name || i.shape !== action.item.shape ? styled(action.item) : action.item) : i));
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
      const worn = baseReducer(state, { type: 'wearItems', ids, outfit: true });
      return { ...worn, outfits: worn.outfits.map((o) => (o.id === action.id ? { ...o, worn: o.worn + 1 } : o)) };
    }
    case 'wearItems': {
      const day = action.day ?? dayKey();
      const now = day === dayKey();
      const at = now ? Date.now() : new Date(`${day}T12:00`).getTime();
      // Logging a whole outfit for a day replaces what was logged for that day,
      // so the Closet, the Planner and the wear counts always agree.
      const before = new Set(action.outfit ? (state.wearLog?.find((e) => e.day === day)?.itemIds ?? []) : []);
      const ids = new Set(action.ids);
      return {
        ...state,
        wardrobe: state.wardrobe.map((i) => {
          if (ids.has(i.id) && !before.has(i.id)) return { ...i, worn: (i.worn ?? 0) + 1, lastWorn: Math.max(i.lastWorn ?? 0, at) };
          if (!ids.has(i.id) && before.has(i.id)) return { ...i, worn: Math.max(0, (i.worn ?? 1) - 1) };
          return i;
        }),
        wornToday: action.outfit && day >= (state.wornToday ?? '') ? day : state.wornToday,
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
      return { ...state, finds: state.finds.filter((f) => f.id !== action.id), picks: state.picks?.filter((f) => f.id !== action.id) };
    case 'signal':
      return withSignal(state, action.kind, action.item);
    case 'picks': {
      const gone = new Set((state.signals ?? []).filter((x) => x.k === 'dismiss').map((x) => x.id));
      const have = new Set(state.wardrobe.map((i) => i.id));
      const known = new Map((state.picks ?? []).map((i) => [i.id, i]));
      for (const i of action.items) if (!gone.has(i.id) && !have.has(i.id)) known.set(i.id, i);
      const picks = [...known.values()].sort((a, b) => (b.foundAt ?? 0) - (a.foundAt ?? 0)).slice(0, 40);
      return { ...state, picks };
    }
    case 'chat':
      return { ...state, chat: action.turns.slice(-40) };
    case 'newChat':
      return state.chat?.length ? { ...state, chats: archiveChat(state), chat: [] } : state;
    case 'openChat': {
      const thread = state.chats?.find((c) => c.id === action.id);
      if (!thread) return state;
      const others = archiveChat(state).filter((c) => c.id !== action.id);
      return { ...state, chats: others, chat: thread.turns };
    }
    case 'deleteChat':
      return { ...state, chats: (state.chats ?? []).filter((c) => c.id !== action.id) };
    case 'picksSeen':
      return { ...state, picksSeenAt: Date.now() };
    case 'findsSettings':
      return { ...state, findsSettings: { ...state.findsSettings, ...action.settings } };
  }
}

export function savedCloset(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Everything on this device that may still point at a photo, a closet set aside as unreadable included. */
export function savedPointers(): string | null {
  try {
    return `${localStorage.getItem(KEY) ?? ''}${localStorage.getItem(KEY + '.unreadable') ?? ''}`;
  } catch {
    return null;
  }
}

const listOf = <T,>(v: unknown, ok: (one: any) => boolean): T[] => (Array.isArray(v) ? v.filter((one) => one && typeof one === 'object' && ok(one)) : []);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** One damaged piece must never cost someone the rest of their closet: keep what's whole, repair what isn't. */
export function mend(saved: Partial<State>): State {
  const pieces = (v: unknown) =>
    listOf<Item>(v, (i) => typeof i.id === 'string' && i.shape in SHAPES).map((i) =>
      typeof i.name === 'string' && /^#[0-9a-f]{3,8}$/i.test(i.color) && Array.isArray(i.styles) && Array.isArray(i.seasons) && i.category
        ? styled(i)
        : {
            ...i,
            name: typeof i.name === 'string' ? i.name : SHAPES[i.shape].label,
            color: /^#[0-9a-f]{3,8}$/i.test(i.color) ? i.color : '#808080',
            styles: Array.isArray(i.styles) ? i.styles : [],
            seasons: Array.isArray(i.seasons) ? i.seasons : [],
            category: SHAPES[i.shape].category,
          },
    );
  const plans = saved.plans && typeof saved.plans === 'object' ? Object.fromEntries(Object.entries(saved.plans).filter(([, ids]) => Array.isArray(ids))) : undefined;
  return {
    ...EMPTY,
    ...saved,
    wardrobe: pieces(saved.wardrobe),
    wishlist: pieces(saved.wishlist),
    finds: pieces(saved.finds),
    picks: saved.picks && pieces(saved.picks),
    outfits: listOf(saved.outfits, (o) => typeof o.id === 'string' && Array.isArray(o.itemIds)),
    wearLog: saved.wearLog && listOf(saved.wearLog, (e) => typeof e.day === 'string' && Array.isArray(e.itemIds)),
    signals: saved.signals && listOf(saved.signals, () => true),
    chat: saved.chat && listOf(saved.chat, (t) => typeof t.content === 'string'),
    chats: saved.chats && listOf(saved.chats, (c) => typeof c.id === 'string' && Array.isArray(c.turns)),
    findsSeen: texts(saved.findsSeen),
    body: { ...EMPTY.body, ...saved.body },
    findsSettings: { ...EMPTY.findsSettings, ...saved.findsSettings },
    plans,
  };
}

function load(): State {
  try {
    const raw = savedCloset();
    if (raw) {
      const saved = mend(JSON.parse(raw));
      // Older saves predate the product photos: pick them up for the sample and shop pieces.
      const withPhoto = (i: Item): Item => {
        const photo = photoFields(i.id);
        // A photo of theirs stays; a store's photo follows the address the app knows now.
        const stale = !i.image || (/^https:/.test(i.image) && i.image !== photo?.image);
        return photo && stale ? { ...i, ...photo } : i;
      };
      saved.wardrobe = saved.wardrobe.map(withPhoto);
      saved.wishlist = saved.wishlist.map(withPhoto);
      return fill(saved);
    }
  } catch {
    // Unreadable: set it aside before anything new is saved over it.
    try {
      localStorage.setItem(KEY + '.unreadable', savedCloset() ?? '');
    } catch {
      /* no room for a second copy */
    }
  }
  return STARTER;
}

/** Saves the closet; false when this device has no room left. */
function save(state: State): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.warn('Could not save wardrobe (storage full?)', e);
    return false;
  }
}

/** The closet, and whether the last save failed (the person must hear about that). */
export function useStore() {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const [unsaved, setUnsaved] = useState(false);
  const latest = useRef(state);
  latest.current = state;
  /** The saved text this tab last wrote or read, to notice when another tab has saved since. */
  const seen = useRef(savedCloset());
  /** A closet taken over from another tab: already saved, so not written back. */
  const taken = useRef<State>();
  useEffect(() => {
    if (state === taken.current) return;
    const write = (light: State) => {
      setUnsaved(!save(light));
      seen.current = savedCloset();
    };
    const { light, missing } = slim(state);
    if (!missing.size) return write(light);
    // New photos go into the database first; the closet that points at them follows.
    void keepPhotos(missing).then(() => write(slim(latest.current).light));
  }, [state]);
  // Open in two tabs: take over what the other one saved, or this one would later save its older closet on top.
  useEffect(() => {
    const catchUp = async () => {
      const raw = savedCloset();
      if (!raw || raw === seen.current) return;
      seen.current = raw;
      try {
        const saved = mend(JSON.parse(raw));
        await fetchPhotos(saved);
        if (seen.current !== raw) return;
        taken.current = fill(saved);
        dispatch({ type: 'replace', state: taken.current });
      } catch {
        /* unreadable: keep this tab's closet */
      }
    };
    const heard = (e: StorageEvent) => void (e.key === KEY && catchUp());
    // A sleeping tab may never hear about it, so look again when it comes back.
    const back = () => void (document.visibilityState === 'visible' && catchUp());
    window.addEventListener('storage', heard);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    return () => {
      window.removeEventListener('storage', heard);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', back);
    };
  }, []);
  return [state, dispatch, unsaved] as const;
}
