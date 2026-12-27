import { hexToHsl, mainColor } from './colors';
import { SHAPES, type Shape } from '../types';
import { straighten } from './straighten';
import { around, clearLegGap } from './legs';
import { boxOf, cropToContent, cutOut, cutWithMask, pairUp, partsOf, together, type Box } from './cutout';
import { look, rankShapes, type Odds } from './vision';
import { png8Url } from './png8';
import { relayed } from './ai';

/** Longest side of a clothing photo: sharp when it fills an iPhone screen. */
export const PIECE = 1000;

export interface Photo {
  dataUrl: string;
  color: string;
  cutout?: boolean;
  /** What it probably is, likeliest first. */
  shapes?: Shape[];
}

async function open<T>(file: File, use: (img: HTMLImageElement) => Promise<T>): Promise<T> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    return await use(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The photo, or one part of it, no larger than `max`. */
function drawn(img: HTMLImageElement, max: number, part: Box = { x: 0, y: 0, w: 1, h: 1 }): HTMLCanvasElement {
  const w = img.width * part.w;
  const h = img.height * part.h;
  const scale = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, img.width * part.x, img.height * part.y, w, h, 0, 0, c.width, c.height);
  return c;
}

/** Resize a photo for storage and estimate the garment's main color. */
export async function processPhoto(file: File, max = 480, opts: { cutout?: boolean } = {}): Promise<Photo> {
  if (opts.cutout) return (await processPieces(file, max, false))[0];
  return open(file, async (img) => plain(drawn(img, max)));
}

function plain(c: HTMLCanvasElement, shapes: Shape[] = []): Photo {
  const g = c.getContext('2d')!;
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  return { dataUrl: c.toDataURL('image/jpeg', 0.82), color: dominantColor(g, c.width, c.height), shapes };
}

/** How much to brighten a photo taken in a dark room. 1 for any normal photo. */
function dimness(c: HTMLCanvasElement): number {
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  const lights: number[] = [];
  for (let i = 0; i < data.length; i += 4 * 37) lights.push(0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]);
  const bright = lights.sort((a, b) => a - b)[Math.floor(lights.length * 0.95)];
  return bright < 105 ? Math.min(2.2, 170 / Math.max(1, bright)) : 1;
}

function brighten(c: HTMLCanvasElement, by: number): HTMLCanvasElement {
  if (by === 1) return c;
  const g = c.getContext('2d')!;
  const px = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < px.data.length; i += 4) for (let k = 0; k < 3; k++) px.data[i + k] *= by;
  g.putImageData(px, 0, 0);
  return c;
}

const S = 320;
const topOf = (o: Odds) => [...o].reduce((a, b) => (b[1] > a[1] ? b : a));

/**
 * Every piece of clothing in a photo, each cut out of its background: one shirt, or a whole outfit
 * laid on the bed. With `many` off it's always one, the photo's main piece. `ready` hears about each
 * piece the moment it is cut out.
 */
export async function processPieces(file: File, max = PIECE, many = true, ready?: (p: Photo) => void): Promise<Photo[]> {
  return open(file, async (img) => {
    // Clothing photos: take the background away so the piece sits cleanly on its tile, and see what it is.
    const whole = drawn(img, max);
    const corner = (x: number, y: number) => whole.getContext('2d')!.getImageData(x, y, 1, 1).data[3] < 16;
    const clear = corner(0, 0) && corner(whole.width - 1, 0) && corner(0, whole.height - 1) && corner(whole.width - 1, whole.height - 1);
    if (clear) {
      const seen = await look(whole, false);
      return [await finish(cropToContent(whole), seen ? rankShapes([seen.odds]) : [])];
    }
    const light = dimness(whole);
    brighten(whole, light);
    const seen = await look(whole, true);
    const parts = seen?.mask ? partsOf(seen.mask, S) : [];
    if (!seen || !parts.length) {
      const cut = cutOut(whole);
      const again = cut && seen ? await look(cut, false) : null;
      const shapes = seen ? rankShapes(again ? [seen.odds, again.odds] : [seen.odds]) : [];
      return [cut ? await finish(cut, shapes) : plain(whole, shapes)];
    }

    let masks = [together(parts)];
    if (many && parts.length > 1 && parts.length <= 12) {
      const kinds: ('shoes' | 'belt' | 'other')[] = [];
      for (const m of parts) {
        const cut = cutWithMask(whole, m, 0.001);
        const kind = cut && (await look(cut, false));
        const shape = kind && topOf(kind.odds)[0];
        kinds.push(shape && SHAPES[shape].category === 'shoes' ? ('shoes' as const) : shape === 'belt' ? ('belt' as const) : ('other' as const));
      }
      masks = pairUp(parts.map((m) => boxOf(m, S)), kinds).map((g) => together(g.map((n) => parts[n])));
    }

    const out: Photo[] = [];
    for (const mask of masks) {
      let from = whole;
      let use = mask;
      const looks = masks.length === 1 ? [seen.odds] : [];
      // Small in the picture: go back to the full photo and look closer, for a sharp edge.
      const b = boxOf(mask, S);
      if (Math.max(b.w, b.h) < 0.72) {
        const [mx, my] = [b.w * 0.12 + 0.01, b.h * 0.12 + 0.01];
        const near: Box = { x: Math.max(0, b.x - mx), y: Math.max(0, b.y - my), w: 0, h: 0 };
        near.w = Math.min(1, b.x + b.w + mx) - near.x;
        near.h = Math.min(1, b.y + b.h + my) - near.y;
        const zoom = brighten(drawn(img, max, near), light);
        const closer = await look(zoom, true);
        if (closer) looks.push(closer.odds);
        const old = zoomed(mask, near);
        // Whatever else is in the closer picture (the next shirt's sleeve) isn't part of this piece.
        // And where the first look was certain (a dark sleeve in shade), it stays.
        const next = closer?.mask?.map((v, i) => (old[i] > 127 ? Math.max(v, old[i]) : old[i] ? v : 0));
        const size = (m: Uint8ClampedArray) => m.reduce((n, v) => n + (v > 127 ? 1 : 0), 0);
        from = zoom;
        use = next && Math.abs(size(next) / Math.max(1, size(old.map((v) => (v > 1 ? v : 0)))) - 1) < 0.3 ? next : old.map((v) => (v > 1 ? v : 0));
      }
      const cut = cutWithMask(from, use);
      if (!cut) continue;
      // A look without the bedspread behind it settles most wrong guesses.
      const { piece, odds } = await upright(cut);
      const shapes = rankShapes(odds ? (piece === cut ? [...looks, odds] : [odds]) : [seen.odds]);
      if (['jeans', 'trousers', 'jumpsuit'].includes(shapes[0])) {
        const g = piece.getContext('2d', { willReadFrequently: true })!;
        const px = g.getImageData(0, 0, piece.width, piece.height);
        const floor = around(from.getContext('2d')!.getImageData(0, 0, from.width, from.height), use, S);
        if (floor && clearLegGap(px, floor)) g.putImageData(px, 0, 0);
      }
      out.push(await finish(piece, shapes));
      ready?.(out[out.length - 1]);
    }
    if (out.length) return out;
    const cut = cutOut(whole);
    return [cut ? await finish(cut, rankShapes([seen.odds])) : plain(whole, rankShapes([seen.odds]))];
  });
}

/** The part of a mask inside `near`, stretched over a whole mask, with a soft 1 a little way around it. */
function zoomed(mask: Uint8ClampedArray, near: Box): Uint8ClampedArray {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= S || y >= S ? 0 : mask[y * S + x]);
  return mask.map((_, i) => {
    const fx = (near.x + (((i % S) + 0.5) / S) * near.w) * S - 0.5;
    const fy = (near.y + ((Math.floor(i / S) + 0.5) / S) * near.h) * S - 0.5;
    const [x, y] = [Math.floor(fx), Math.floor(fy)];
    const [u, v] = [fx - x, fy - y];
    const own = (at(x, y) * (1 - u) + at(x + 1, y) * u) * (1 - v) + (at(x, y + 1) * (1 - u) + at(x + 1, y + 1) * u) * v;
    if (own > 1) return own;
    for (const d of [2, 4]) for (const [p, q] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if (at(x + p, y + q) > 40) return 1;
    return 0;
  });
}

function turned(from: HTMLCanvasElement, by: 90 | 180 | 270): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = by === 180 ? from.width : from.height;
  c.height = by === 180 ? from.height : from.width;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.translate(c.width / 2, c.height / 2);
  g.rotate((by * Math.PI) / 180);
  g.drawImage(from, -from.width / 2, -from.height / 2);
  return c;
}

/** A piece photographed lying sideways is turned the right way up, but only when that makes it far easier to recognize. */
async function upright(cut: HTMLCanvasElement): Promise<{ piece: HTMLCanvasElement; odds?: Odds }> {
  const seen = await look(cut, false);
  if (!seen) return { piece: cut };
  let best = { piece: cut, odds: seen.odds };
  const [, sure] = topOf(seen.odds);
  // Much wider than tall: long clothes lying on their side, or a top with its arms out.
  const lying = cut.width > cut.height * 1.5;
  if (sure >= 0.45 && !lying) return best;
  let top = lying ? sure : sure + 0.19;
  for (const t of [90, 180, 270] as const) {
    const c = turned(cut, t);
    const again = await look(c, false);
    if (!again) continue;
    const [shape, odds] = topOf(again.odds);
    if (odds > top && !['shoes', 'accessory'].includes(SHAPES[shape].category)) (top = odds), (best = { piece: c, odds: again.odds });
  }
  // Both ends of trousers look alike to the model, but only the hems have a gap between them.
  if (best.piece !== cut && ['trousers', 'jeans', 'jumpsuit'].includes(topOf(best.odds)[0]) && legsUp(best.piece)) best = { ...best, piece: turned(best.piece, 180) };
  return best;
}

function legsUp(c: HTMLCanvasElement): boolean {
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  const gap = (from: number, to: number) => {
    let open = 0;
    let all = 0;
    for (let y = Math.floor(c.height * from); y < c.height * to; y += 2) {
      let [first, last, solid] = [-1, -1, 0];
      for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 128) (first < 0 && (first = x), (last = x), solid++);
      if (first >= 0) (open += last - first + 1 - solid), (all += last - first + 1);
    }
    return all ? open / all : 0;
  };
  return gap(0.02, 0.35) > gap(0.65, 0.98) + 0.04;
}

async function finish(cut: HTMLCanvasElement, shapes: Shape[]): Promise<Photo> {
  // Shoes and bags stand the way they were put; clothes hang straight even if the photo was crooked.
  const hangs = shapes[0] && !['shoes', 'accessory'].includes(SHAPES[shapes[0]].category);
  const color = dominantColor(cut.getContext('2d')!, cut.width, cut.height, true);
  return { dataUrl: await small(hangs ? straighten(cut) : cut), color, cutout: true, shapes };
}

/** A cut-out small enough to back up (about 170 KB): shrink it until it fits. */
async function small(c: HTMLCanvasElement, max = 230_000): Promise<string> {
  let cur = c;
  for (;;) {
    const webp = cur.toDataURL('image/webp', 0.88);
    const url = webp.startsWith('data:image/webp') ? webp : await png8Url(cur).catch(() => cur.toDataURL('image/png'));
    if (url.length <= max || Math.max(cur.width, cur.height) < 160) return url;
    const by = Math.min(0.9, Math.max(0.5, Math.sqrt(max / url.length)));
    const n = document.createElement('canvas');
    n.width = Math.round(cur.width * by);
    n.height = Math.round(cur.height * by);
    const g = n.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, n.width, n.height);
    cur = n;
  }
}

function dominantColor(ctx: CanvasRenderingContext2D, w: number, h: number, whole = false): string {
  // Look at the central area, where the garment usually is, and skip
  // background-looking pixels (very light, near-white studio backdrops).
  const x0 = whole ? 0 : Math.floor(w * 0.25);
  const y0 = whole ? 0 : Math.floor(h * 0.25);
  const cw = whole ? w : Math.max(1, Math.floor(w * 0.5));
  const ch = whole ? h : Math.max(1, Math.floor(h * 0.5));
  const { data } = ctx.getImageData(x0, y0, cw, ch);
  const hex = mainColor(data, !whole) ?? '#f4f4f0';
  return hexToHsl(hex).l > 0.97 ? '#f4f4f0' : hex;
}

/**
 * Copies a store's product photo onto the device, with the plain studio background removed,
 * so the piece keeps its photo even if the store takes the page down. Undefined if it can't.
 */
export async function keepStorePhoto(url: string): Promise<string | undefined> {
  const via = relayed(url);
  if (!via) return undefined;
  try {
    const res = await fetch(via);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return undefined;
    return (await processPhoto(new File([blob], 'store-photo', { type: blob.type }), PIECE, { cutout: true })).dataUrl;
  } catch {
    return undefined;
  }
}

/** A smaller copy that keeps its clear background, for keeping in a chat. */
export async function smaller(dataUrl: string, max: number): Promise<string> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const c = drawn(img, max);
  const webp = c.toDataURL('image/webp', 0.8);
  return webp.startsWith('data:image/webp') ? webp : png8Url(c).catch(() => c.toDataURL('image/png'));
}
