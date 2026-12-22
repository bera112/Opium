import type { Item } from '../types';
import type { State } from './store';

/** Splits the saved state into one small document plus its photos, and puts it back together. */

const PHOTO_MAX = 240_000;
const isData = (s?: string) => !!s && s.startsWith('data:');
const photoKey = (id: string) => `photo-${id.replace(/[^A-Za-z0-9_\-.~:@+]/g, '_')}`.slice(0, 190);

export function strip(state: State) {
  const photos = new Map<string, string>();
  const keep = (i: Item): Item => {
    if (!isData(i.image)) return i;
    if (i.image!.length <= PHOTO_MAX) photos.set(photoKey(i.id), i.image!);
    return { ...i, image: `photo:${photoKey(i.id)}` };
  };
  const body = {
    ...state,
    wardrobe: state.wardrobe.map(keep),
    wishlist: state.wishlist.map(keep),
    finds: state.finds.slice(0, 40),
    body: { ...state.body, photo: undefined as string | undefined },
  };
  if (isData(state.body.photo) && state.body.photo!.length <= PHOTO_MAX) {
    photos.set('photo-body', state.body.photo!);
    body.body.photo = 'photo:photo-body';
  }
  return { json: JSON.stringify(body), photos };
}

/** The photo keys a stripped state points at. */
export function photoKeys(saved: State): string[] {
  const all = [...(saved.wardrobe ?? []), ...(saved.wishlist ?? [])].map((i) => i.image).concat(saved.body?.photo);
  return [...new Set(all.filter((v): v is string => !!v?.startsWith('photo:')).map((v) => v.slice(6)))];
}

/** A photo the copy doesn't have (too big, or not sent yet) stays as it is on this device. */
export function refill(cur: State, saved: State, photos: Map<string, string>): State {
  const here = new Map([...cur.wardrobe, ...cur.wishlist].map((i) => [i.id, i.image]));
  const fill = (i: Item): Item => (i.image?.startsWith('photo:') ? { ...i, image: photos.get(i.image.slice(6)) ?? here.get(i.id) } : i);
  return {
    ...cur,
    ...saved,
    wardrobe: (saved.wardrobe ?? []).map(fill),
    wishlist: (saved.wishlist ?? []).map(fill),
    body: { ...cur.body, ...saved.body, photo: photos.get('photo-body') ?? cur.body.photo },
    findsSettings: { ...cur.findsSettings, ...saved.findsSettings },
  };
}
