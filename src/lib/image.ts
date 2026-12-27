import { hexToHsl, mainColor } from './colors';
import { SHAPES, type Shape } from '../types';
import { straighten } from './straighten';
import { around, clearLegGap } from './legs';
import { cropToContent, cutOut, cutWithMask } from './cutout';
import { look, rankShapes } from './vision';
import { png8Url } from './png8';
import { relayed } from './ai';

/** Longest side of a clothing photo: sharp when it fills an iPhone screen. */
export const PIECE = 1000;

/** Resize a photo for storage and estimate the garment's main color. */
export async function processPhoto(file: File, max = 480, opts: { cutout?: boolean } = {}): Promise<{ dataUrl: string; color: string; cutout?: boolean; shapes?: Shape[] }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    let shapes: Shape[] = [];
    if (opts.cutout) {
      // Clothing photos: take the background away so the piece sits cleanly on its tile, and see what it is.
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const corner = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3] < 16;
      const clear = corner(0, 0) && corner(canvas.width - 1, 0) && corner(0, canvas.height - 1) && corner(canvas.width - 1, canvas.height - 1);
      const seen = await look(canvas, !clear);
      const cut = clear ? cropToContent(canvas) : (seen?.mask && cutWithMask(canvas, seen.mask)) || cutOut(canvas);
      // A second look without the bedspread behind it settles most wrong guesses.
      const again = cut && !clear && seen ? await look(cut, false) : null;
      shapes = seen ? rankShapes(again ? [seen.odds, again.odds] : [seen.odds]) : [];
      if (cut) {
        if (seen?.mask && ['jeans', 'trousers', 'jumpsuit'].includes(shapes[0])) {
          const g = cut.getContext('2d', { willReadFrequently: true })!;
          const px = g.getImageData(0, 0, cut.width, cut.height);
          const floor = around(ctx.getImageData(0, 0, canvas.width, canvas.height), seen.mask, 320);
          if (floor && clearLegGap(px, floor)) g.putImageData(px, 0, 0);
        }
        // Shoes and bags stand the way they were put; clothes hang straight even if the photo was crooked.
        const hangs = shapes[0] && !['shoes', 'accessory'].includes(SHAPES[shapes[0]].category);
        const color = dominantColor(cut.getContext('2d')!, cut.width, cut.height, true);
        return { dataUrl: await small(hangs ? straighten(cut) : cut), color, cutout: true, shapes };
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.82), color: dominantColor(ctx, canvas.width, canvas.height), shapes };
  } finally {
    URL.revokeObjectURL(url);
  }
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
