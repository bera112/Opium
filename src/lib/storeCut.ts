import { useEffect, useState, type RefObject } from 'react';
import { relayed } from './ai';
import { cleanEdge, cropToContent, cutWithMask } from './cutout';
import { PHOTOS } from './photos';
import { look } from './vision';

/**
 * Store photos come with a studio background. This takes it away on the device, so pieces
 * stand on their own on every screen. For the photos we know, only the garment's outline
 * ships with the app (public/masks), which makes the cut instant; anything new is
 * outlined by the on-device model. Results are kept in the browser's cache.
 */
const STORE = 'hanger-cuts-2';
if (typeof caches !== 'undefined') void caches.delete('hanger-cuts-1').catch(() => undefined);
const known = new Map(Object.entries(PHOTOS).map(([id, p]) => [p.url, id]));
const cuts = new Map<string, Promise<string | undefined>>();
const ready = new Map<string, string | undefined>();

/** When a cut-out last failed, so it's tried again later rather than given up on. */
const failed = new Map<string, number>();
const RETRY = 20_000;

/** Our own catalog: without a cut-out these fall back to a drawing, never a photo in a white box. */
export const inCatalog = (url?: string) => !!url && known.has(url);

const isStorePhoto = (url?: string): url is string => !!url && !!relayed(url);

/** The model takes a second or so a photo: one at a time. */
let line: Promise<unknown> = Promise.resolve();
const inLine = <T,>(job: () => Promise<T>) => {
  const p = line.then(job);
  line = p.catch(() => undefined);
  return p;
};

async function outline(id: string): Promise<Uint8ClampedArray | undefined> {
  const res = await fetch(`./masks/${id}.webp`);
  if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) return undefined;
  const img = await createImageBitmap(await res.blob());
  const c = document.createElement('canvas');
  c.width = c.height = 320;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 320, 320);
  return g.getImageData(0, 0, 320, 320).data.filter((_, i) => i % 4 === 0);
}

/** The studio's color: the lighter of the two top corners. */
function backdrop(g: CanvasRenderingContext2D, w: number): [number, number, number] {
  const [a, b] = [2, w - 3].map((x) => g.getImageData(x, 2, 1, 1).data);
  const c = a[0] + a[1] + a[2] > b[0] + b[1] + b[2] ? a : b;
  return [c[0], c[1], c[2]];
}

/** On a slow connection the wall comes before what hangs on it. Never for longer than a couple of seconds. */
let wall: Promise<unknown> = Promise.resolve();
export const wallFirst = (loaded: Promise<unknown>) => {
  wall = Promise.race([loaded.catch(() => undefined), new Promise((r) => setTimeout(r, 2500))]);
};

async function make(url: string): Promise<Blob | undefined> {
  await wall;
  const id = known.get(url);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12_000);
  const [res, mask] = await Promise.all([fetch(relayed(url)!, { signal: stop.signal }).finally(() => clearTimeout(timer)), id ? outline(id).catch(() => undefined) : undefined]);
  if (!res.ok) return undefined;
  const img = await createImageBitmap(await res.blob());
  const k = Math.min(1, 760 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, c.width, c.height);
  const clear = [0, c.width - 1].every((x) => g.getImageData(x, 0, 1, 1).data[3] < 16);
  const m = clear ? undefined : (mask ?? (await inLine(() => look(c, true)))?.mask);
  const masked = !clear && m && cutWithMask(c, m);
  const cut = clear ? cropToContent(c) : masked && cleanEdge(masked, backdrop(g, c.width));
  return cut ? await new Promise<Blob | undefined>((r) => cut.toBlob((b) => r(b ?? undefined), 'image/webp', 0.9)) : undefined;
}

/** A cut-out of a store photo, as a local address. Undefined when it can't be made. */
export function storeCut(url: string): Promise<string | undefined> {
  let p = cuts.get(url);
  if (!p) {
    p = (async () => {
      const shelf = 'caches' in window ? await caches.open(STORE).catch(() => undefined) : undefined;
      const key = `/cut?u=${encodeURIComponent(url)}`;
      let blob = await (await shelf?.match(key).catch(() => undefined))?.blob();
      if (!blob) {
        blob = await make(url);
        if (blob) void shelf?.put(key, new Response(blob)).catch(() => undefined);
      }
      return blob && URL.createObjectURL(blob);
    })().catch(() => undefined);
    void p.then((u) => {
      ready.set(url, u);
      if (u) return;
      failed.set(url, Date.now());
      cuts.delete(url);
    });
    cuts.set(url, p);
  }
  return p;
}

/** null while it's being made (only once it nears the screen), undefined if there is no cut-out. */
export function useStoreCut(url: string | undefined, ref: RefObject<HTMLElement>): string | null | undefined {
  const [, redraw] = useState(0);
  const wanted = isStorePhoto(url) && !ready.get(url) && Date.now() - (failed.get(url) ?? 0) > RETRY;
  useEffect(() => {
    if (!wanted || !ref.current) return;
    let live = true;
    const io = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        io.disconnect();
        void storeCut(url!).then(() => live && redraw((n) => n + 1));
      },
      { rootMargin: '500px' },
    );
    io.observe(ref.current);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [url, wanted, ref]);
  if (!isStorePhoto(url)) return undefined;
  return ready.has(url) ? ready.get(url) : null;
}
