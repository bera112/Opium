import type { State } from './store';
import { parseBackup } from './backup';

/**
 * Hanger's web address changed. The old addresses send people to the new one and hand over
 * what this browser saved there, since a browser keeps each address's data apart.
 *
 * - Nothing of their own saved: straight to the new address.
 * - A closet: it travels packed in the link's #fragment, which never reaches a server.
 * - A closet too big for a link (many photos): one tap opens the new address and passes it across.
 *
 * The new address only accepts a closet that really came from an old address (checked by
 * referrer or message origin), and never replaces an existing closet without asking.
 */
export const HOME = 'https://hanger-stylist.vercel.app';
const OLD = ['https://hanger-scent-sampled.vercel.app', 'https://hanger-ashen.vercel.app'];

const STATE = 'opium.v1';
const CODE = 'hanger-backup-code';
const UNSAVED = 'hanger-backup-unsaved';
const TAKEN = 'hanger-moved-in';
const MAX_LINK = 900_000;

export interface Parcel {
  state: string;
  code?: string;
  unsaved?: boolean;
}

/** `taken` remembers the answer was yes, so the old link doesn't offer it again. */
export interface Waiting {
  state: State;
  taken: () => void;
}

export async function pack(p: Parcel): Promise<string> {
  const zipped = new Response(new Blob([JSON.stringify(p)]).stream().pipeThrough(new CompressionStream('gzip')));
  const bytes = new Uint8Array(await zipped.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function unpack(text: string): Promise<Parcel> {
  const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}

const isOwn = (state: string | null) => {
  try {
    return !!state && !!JSON.parse(state).welcomed;
  } catch {
    return false;
  }
};

/** What this browser saved here, or nothing if it's only the untouched sample closet. */
export function parcelHere(store: Pick<Storage, 'getItem'> = localStorage): Parcel | undefined {
  const state = store.getItem(STATE);
  const code = store.getItem(CODE) ?? undefined;
  if (!state || (!isOwn(state) && !code)) return undefined;
  return { state, code, unsaved: !!store.getItem(UNSAVED) };
}

async function digest(text: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Puts a closet from the old address in place before the app starts. Returns it instead
 * when there is already a closet here, so the app can ask first.
 */
export async function takeIn(p: Parcel, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): Promise<Waiting | undefined> {
  const state = parseBackup({ app: 'hanger', state: JSON.parse(p.state) });
  const id = await digest(p.state);
  if (store.getItem(TAKEN) === id) return undefined;
  if (isOwn(store.getItem(STATE)) || store.getItem(CODE)) {
    return { state, taken: () => store.setItem(TAKEN, id) };
  }
  store.setItem(STATE, JSON.stringify(state));
  if (p.code) {
    store.setItem(CODE, p.code);
    if (p.unsaved) store.setItem(UNSAVED, '1');
  }
  store.setItem(TAKEN, id);
  return undefined;
}

/** A closet waiting for a yes, because this browser already had another one here. */
export let waiting: Waiting | undefined;

/** Runs before the app. True when this is an old address and the page is on its way out. */
export async function settle(): Promise<boolean> {
  try {
    if (OLD.includes(location.origin)) {
      await leave();
      return true;
    }
    if (location.origin === HOME) await arrive();
  } catch (e) {
    console.warn('Could not bring the old closet over', e);
    // Never trap anyone on the old address, but never drop a closet silently either.
    if (OLD.includes(location.origin)) {
      const p = parcelHere();
      if (p) askToMove(p);
      else location.replace(HOME);
      return true;
    }
  }
  return false;
}

async function leave() {
  const target = HOME + location.pathname + location.search;
  const p = parcelHere();
  if (!p) return location.replace(target);
  const packed = await pack(p);
  if (packed.length <= MAX_LINK) return location.replace(`${target}#closet=${packed}`);
  askToMove(p);
}

/** The closet is too big for a link: a tap opens the new address, which asks this page for it. */
function askToMove(p: Parcel) {
  const root = document.getElementById('root')!;
  root.innerHTML =
    '<div class="moved"><h1>Hanger has a new address</h1><p>Tap once to bring your closet along.</p><button class="btn primary">Move my closet</button></div>';
  root.querySelector('button')!.addEventListener('click', () => {
    const next = window.open(`${HOME}/#moving`);
    if (!next) return location.assign(HOME);
    window.addEventListener('message', (e) => {
      if (e.origin === HOME && e.source === next && e.data === 'hanger:ready') next.postMessage({ closet: p }, HOME);
    });
  });
}

async function arrive() {
  const { hash } = location;
  if (hash !== '#moving' && !hash.startsWith('#closet=')) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (hash === '#moving') {
    const p = await fromOpener();
    if (p) waiting = await takeIn(p);
  } else if (document.referrer && OLD.includes(new URL(document.referrer).origin)) {
    waiting = await takeIn(await unpack(hash.slice(8)));
  }
}

function fromOpener(): Promise<Parcel | undefined> {
  const from = window.opener as Window | null;
  if (!from) return Promise.resolve(undefined);
  return new Promise((done) => {
    const stop = window.setTimeout(() => done(undefined), 15_000);
    window.addEventListener('message', (e) => {
      if (!OLD.includes(e.origin) || e.source !== from || !e.data?.closet) return;
      window.clearTimeout(stop);
      done(e.data.closet as Parcel);
    });
    // Only the old address that opened this page receives it; the others don't match.
    for (const o of OLD) from.postMessage('hanger:ready', o);
  });
}
