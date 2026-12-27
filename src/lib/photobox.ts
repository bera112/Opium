import type { Item } from '../types';
import type { State } from './store';

/**
 * Where your photos live on this device. Browsers give an app about 5 MB for its settings
 * (localStorage), which a closet of photos outgrows; the browser's database holds far more.
 * The saved closet keeps a pointer (`held:<fingerprint>`) and the photo sits in the database
 * under that fingerprint. A photo is always written before anything points at it, and one that
 * can't be written stays inside the saved closet as before, so nothing is lost half way.
 */
const PREFIX = 'held:';
const KEEP_LOOSE = 7 * 24 * 3600_000;
/** Tiny pictures aren't worth a trip to the database. */
const MIN = 2_000;

interface Row {
  data: string;
  at: number;
}

const held = new Map<string, string>();
let db: IDBDatabase | undefined;

export const isHeld = (s?: string) => !!s?.startsWith(PREFIX);

/** A short fingerprint of a photo (two mixed 32-bit hashes plus its length). */
export function fingerprint(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}${s.length.toString(36)}`;
}

const prints = new Map<string, string>();
const printOf = (s: string) => {
  let p = prints.get(s);
  if (!p) prints.set(s, (p = fingerprint(s)));
  return p;
};

function swap(state: State, change: (image: string) => string): State {
  const each = (i: Item): Item => {
    if (!i.image) return i;
    const image = change(i.image);
    return image === i.image ? i : { ...i, image };
  };
  const photo = state.body?.photo;
  return { ...state, wardrobe: state.wardrobe.map(each), wishlist: state.wishlist.map(each), body: photo ? { ...state.body, photo: change(photo) } : state.body };
}

/** The closet with every photo the database already has replaced by its pointer, and the photos it still lacks. */
export function slim(state: State, have: { has(k: string): boolean } = held) {
  const missing = new Map<string, string>();
  const light = swap(state, (image) => {
    if (!image.startsWith('data:') || image.length < MIN) return image;
    const k = printOf(image);
    if (have.has(k)) return PREFIX + k;
    missing.set(k, image);
    return image;
  });
  return { light, missing };
}

/** Puts the photos back. A pointer whose photo can't be read right now is kept, never dropped. */
export function fill(state: State, from: { get(k: string): string | undefined } = held): State {
  return swap(state, (image) => (isHeld(image) ? (from.get(image.slice(PREFIX.length)) ?? image) : image));
}

/** True while some photo couldn't be read; copies of the closet elsewhere must not be overwritten then. */
export const incomplete = (state: State) => [...state.wardrobe, ...state.wishlist].some((i) => isHeld(i.image)) || isHeld(state.body?.photo);

function open(): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    // iPhones sometimes never answer the first request after a cold start, so don't wait forever.
    const t = setTimeout(() => fail(new Error('timeout')), 2500);
    const req = indexedDB.open('hanger', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos');
    req.onsuccess = () => (clearTimeout(t), done(req.result));
    req.onerror = () => (clearTimeout(t), fail(req.error));
  });
}

const finished = (tx: IDBTransaction) =>
  new Promise<void>((done, fail) => {
    tx.oncomplete = () => done();
    tx.onabort = tx.onerror = () => fail(tx.error);
  });

/** Reads the photos in before the app starts. */
export async function openPhotos(saved: string | null): Promise<void> {
  try {
    db = await open().catch(open);
    db.onversionchange = () => db?.close();
    const tx = db.transaction('photos', 'readwrite');
    const box = tx.objectStore('photos');
    const cursor = box.openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      const k = String(c.key);
      const row = c.value as Row;
      // Photos nothing has pointed at for a week belong to deleted pieces.
      if (!saved?.includes(PREFIX + k) && Date.now() - row.at > KEEP_LOOSE) c.delete();
      else held.set(k, row.data);
      c.continue();
    };
    await finished(tx);
  } catch (e) {
    console.warn('Photo storage unavailable, keeping photos with the closet', e);
    db = undefined;
  }
}

/** Phones drop the database while an app sleeps, so one failure means: connect again, then retry once. */
async function transact(mode: IDBTransactionMode): Promise<IDBTransaction> {
  if (!db) throw new Error('no photo storage');
  try {
    return db.transaction('photos', mode, { durability: 'strict' });
  } catch {
    db = await open();
    db.onversionchange = () => db?.close();
    return db.transaction('photos', mode, { durability: 'strict' });
  }
}

/** Reads photos another tab stored after this one started. */
export async function fetchPhotos(state: State): Promise<void> {
  const want = [...state.wardrobe, ...state.wishlist].map((i) => i.image).concat(state.body?.photo).filter(isHeld).map((p) => p!.slice(PREFIX.length)).filter((k) => !held.has(k));
  if (!want.length) return;
  try {
    const tx = await transact('readonly');
    const box = tx.objectStore('photos');
    for (const k of want) {
      const req = box.get(k);
      req.onsuccess = () => req.result && held.set(k, (req.result as Row).data);
    }
    await finished(tx);
  } catch (e) {
    console.warn('Could not read photos', e);
  }
}

/** Stores photos; true once they are safely written. */
export async function keepPhotos(photos: Map<string, string>): Promise<boolean> {
  if (!db) return false;
  try {
    const tx = await transact('readwrite');
    const box = tx.objectStore('photos');
    for (const [k, data] of photos) box.put({ data, at: Date.now() } satisfies Row, k);
    await finished(tx);
    for (const [k, data] of photos) held.set(k, data);
    // Ask the browser not to clear this under pressure. Safari and Chrome decide by themselves.
    void navigator.storage?.persist?.().catch(() => false);
    return true;
  } catch (e) {
    console.warn('Could not store photos', e);
    return false;
  }
}
