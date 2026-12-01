import { useEffect, useReducer } from 'react';
import type { BodyProfile, Item, SavedOutfit, StyleProfile } from '../types';
import { STARTER_WARDROBE } from './data';

export interface State {
  wardrobe: Item[];
  /** Shop items you're considering: catalog picks or finds from any store. */
  wishlist: Item[];
  outfits: SavedOutfit[];
  body: BodyProfile;
  style?: StyleProfile;
}

export type Action =
  | { type: 'addItem'; item: Item }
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
  | { type: 'style'; style: StyleProfile };

const KEY = 'opium.v1';

const BODY: BodyProfile = { skin: '#c99a76', build: 'regular' };
export const EMPTY: State = { wardrobe: [], wishlist: [], outfits: [], body: BODY };
export const STARTER: State = { wardrobe: STARTER_WARDROBE, wishlist: [], outfits: [], body: BODY };

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'addItem':
      return { ...state, wardrobe: [action.item, ...state.wardrobe] };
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
    case 'wearOutfit':
      return { ...state, outfits: state.outfits.map((o) => (o.id === action.id ? { ...o, worn: o.worn + 1 } : o)) };
    case 'replace':
      return action.state;
    case 'body':
      return { ...state, body: { ...state.body, ...action.body } };
    case 'style':
      return { ...state, style: action.style };
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = { ...EMPTY, ...JSON.parse(raw) } as State;
      // Older saves predate stock photos: pick them up for the starter pieces.
      const starter = new Map(STARTER_WARDROBE.map((i) => [i.id, i]));
      saved.wardrobe = saved.wardrobe.map((i) => (!i.image && starter.get(i.id)?.image ? { ...i, image: starter.get(i.id)!.image, imageCredit: starter.get(i.id)!.imageCredit } : i));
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
