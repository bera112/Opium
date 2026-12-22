import { hexToHsl, rgbToHex } from './colors';
import { cutOut } from './cutout';
import { relayed } from './ai';

/** Resize a photo for storage and estimate the garment's main color. */
export async function processPhoto(file: File, max = 480, opts: { cutout?: boolean } = {}): Promise<{ dataUrl: string; color: string; cutout?: boolean }> {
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
    if (opts.cutout) {
      // Clothing photos: remove a plain background so the piece sits cleanly on its tile.
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      // Already cut out (a saved sticker or transparent PNG): keep it as it is.
      const corner = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3] < 16;
      const clear = corner(0, 0) && corner(canvas.width - 1, 0) && corner(0, canvas.height - 1) && corner(canvas.width - 1, canvas.height - 1);
      const cut = clear ? canvas : cutOut(canvas);
      if (cut) {
        const color = dominantColor(cut.getContext('2d')!, cut.width, cut.height, true);
        return { dataUrl: cut.toDataURL('image/png'), color, cutout: true };
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.82), color: dominantColor(ctx, canvas.width, canvas.height) };
  } finally {
    URL.revokeObjectURL(url);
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
  const buckets = new Map<string, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < data.length; i += 16) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (data[i + 3] < 128) continue; // transparent (cut-out background)
    if (r > 238 && g > 238 && b > 238) continue;
    const k = `${r >> 5},${g >> 5},${b >> 5}`;
    const e = buckets.get(k) ?? { r: 0, g: 0, b: 0, n: 0 };
    e.r += r;
    e.g += g;
    e.b += b;
    e.n++;
    buckets.set(k, e);
  }
  let best: { r: number; g: number; b: number; n: number } | undefined;
  for (const e of buckets.values()) if (!best || e.n > best.n) best = e;
  if (!best) return '#f4f4f0';
  const hex = rgbToHex(best.r / best.n, best.g / best.n, best.b / best.n);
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
    return (await processPhoto(new File([blob], 'store-photo', { type: blob.type }), 600, { cutout: true })).dataUrl;
  } catch {
    return undefined;
  }
}
