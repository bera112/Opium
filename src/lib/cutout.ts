/**
 * Background removal for clothing photos, done on the device.
 * Flood-fills from the image border through similar colors (a plain wall, a bed, a
 * studio backdrop) and makes it transparent. Busy backgrounds can't be separated
 * this way; then it returns null and the photo is kept as it is.
 */

/** True when the image already has a transparent border (it's a cut-out). */
function alreadyCut(data: Uint8ClampedArray, w: number, h: number): boolean {
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  return corners.every((i) => data[i * 4 + 3] < 16);
}

export function cropToContent(src: HTMLCanvasElement, pad = 0): HTMLCanvasElement {
  const g = src.getContext('2d')!;
  const { data, width, height } = g.getImageData(0, 0, src.width, src.height);
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return src;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = document.createElement('canvas');
  out.width = w + pad * 2;
  out.height = h + pad * 2;
  out.getContext('2d')!.drawImage(src, x0, y0, w, h, pad, pad, w, h);
  return out;
}

/** Removes a plain background from a canvas, in place. Returns the cropped cut-out, or null. */
export function cutOut(c: HTMLCanvasElement): HTMLCanvasElement | null {
  const g = c.getContext('2d', { willReadFrequently: true })!;
  let px: ImageData;
  try {
    px = g.getImageData(0, 0, c.width, c.height);
  } catch {
    return null; // cross-origin image without CORS
  }
  const { data, width: w, height: h } = px;
  if (alreadyCut(data, w, h)) return cropToContent(c);

  const bg = new Uint8Array(w * h);
  const queue: number[] = [];
  const near = (i: number, r: number, gg: number, b: number) => {
    const dr = data[i * 4] - r;
    const dg = data[i * 4 + 1] - gg;
    const db = data[i * 4 + 2] - b;
    return dr * dr + dg * dg + db * db < 30 * 30;
  };
  const seed = (i: number) => {
    if (!bg[i]) {
      bg[i] = 1;
      queue.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  while (queue.length) {
    const i = queue.pop()!;
    const r = data[i * 4];
    const gg = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const x = i % w;
    const y = (i - x) / w;
    const nbrs = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const n of nbrs) if (n >= 0 && !bg[n] && near(n, r, gg, b)) seed(n);
  }
  let kept = 0;
  for (let i = 0; i < w * h; i++) if (!bg[i]) kept++;
  const share = kept / (w * h);
  if (share < 0.08 || share > 0.85) return null;

  // Soften the edge: pixels next to the background get partial transparency.
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) {
      data[i * 4 + 3] = 0;
      continue;
    }
    const x = i % w;
    const y = (i - x) / w;
    const edge = (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (y > 0 && bg[i - w]) || (y < h - 1 && bg[i + w]);
    if (edge) data[i * 4 + 3] = 150;
  }
  g.putImageData(px, 0, 0);
  return cropToContent(c);
}

/**
 * Cuts along a 320×320 garment mask from the on-device model. Works on a bed, a floor or a
 * hanger. Null when the mask is empty or covers everything, so the caller can try another way.
 */
export function cutWithMask(c: HTMLCanvasElement, mask: Uint8ClampedArray, least = 0.02): HTMLCanvasElement | null {
  const S = 320;
  const keep = mainPieces(mask, S);
  const share = keep.reduce((n, v) => n + (v > 127 ? 1 : 0), 0) / keep.length;
  if (share < least || share > 0.97) return null;
  const m = document.createElement('canvas');
  m.width = m.height = S;
  const mg = m.getContext('2d')!;
  const px = mg.createImageData(S, S);
  for (let i = 0; i < keep.length; i++) px.data[i * 4 + 3] = keep[i];
  mg.putImageData(px, 0, 0);
  const out = document.createElement('canvas');
  out.width = c.width;
  out.height = c.height;
  const g = out.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  g.imageSmoothingQuality = 'high';
  g.drawImage(m, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over';
  return cropToContent(out);
}

/** The separate pieces in a mask, biggest first, each as its own mask. Specks (a floor gap, a stray sock) are left out. */
export function partsOf(mask: Uint8ClampedArray, size: number): Uint8ClampedArray[] {
  const id = new Int32Array(mask.length);
  const area = [0];
  for (let s = 0; s < mask.length; s++) {
    if (mask[s] < 40 || id[s]) continue;
    const n = area.length;
    area.push(0);
    const stack = [s];
    id[s] = n;
    while (stack.length) {
      const i = stack.pop()!;
      area[n]++;
      const x = i % size;
      for (const k of [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size]) if (k >= 0 && k < mask.length && !id[k] && mask[k] >= 40) (id[k] = n), stack.push(k);
    }
  }
  const min = Math.max(...area) / 10;
  return area
    .map((a, n) => ({ a, n }))
    .filter((p) => p.n && p.a >= min)
    .sort((x, y) => y.a - x.a)
    .map(({ n }) => mask.map((v, i) => (id[i] === n ? v : 0)));
}

export const together = (masks: Uint8ClampedArray[]) => masks[0].map((_, i) => masks.reduce((m, k) => Math.max(m, k[i]), 0));

/** Keeps the largest piece and anything a tenth its size, like the other shoe. */
export function mainPieces(mask: Uint8ClampedArray, size: number): Uint8ClampedArray {
  const parts = partsOf(mask, size);
  return parts.length ? together(parts) : mask.map(() => 0);
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Where a mask is, as fractions of the picture. */
export function boxOf(mask: Uint8ClampedArray, size: number): Box {
  let [x0, y0, x1, y1] = [size, size, -1, -1];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] < 40) continue;
    const x = i % size;
    const y = Math.floor(i / size);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return { x: x0 / size, y: y0 / size, w: Math.max(0, x1 - x0 + 1) / size, h: Math.max(0, y1 - y0 + 1) / size };
}

/**
 * Which parts belong to one piece: the two shoes of a pair, the two ends of a belt, or parts that
 * lie across each other. `kinds` is what each part looks like on its own.
 */
export function pairUp(boxes: Box[], kinds: ('shoes' | 'belt' | 'other')[]): number[][] {
  const groups: number[][] = [];
  const left = new Set(boxes.keys());
  const over = (a: Box, b: Box) => (Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))) / Math.min(a.w * a.h, b.w * b.h);
  const gap = (a: Box, b: Box) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
  for (const n of boxes.keys()) {
    if (!left.has(n)) continue;
    left.delete(n);
    const group = [n];
    if (kinds[n] !== 'other') {
      const mate = [...left].filter((m) => kinds[m] === kinds[n]).sort((a, b) => gap(boxes[n], boxes[a]) - gap(boxes[n], boxes[b]))[0];
      if (mate != null) (group.push(mate), left.delete(mate));
    }
    for (const m of [...left]) if (kinds[m] === 'other' && kinds[n] === 'other' && over(boxes[n], boxes[m]) > 0.45) (group.push(m), left.delete(m));
    groups.push(group);
  }
  return groups;
}

/**
 * Cleans a masked cut-out of the studio backdrop it came from: slivers of backdrop the mask
 * wasn't sure about (between trouser legs, under an arm) go, and the soft edge loses its tint.
 * Pieces close to the backdrop's own color (a white tee on white) keep their shape.
 */
export function cleanEdge(c: HTMLCanvasElement, bg: readonly [number, number, number]): HTMLCanvasElement {
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const px = g.getImageData(0, 0, c.width, c.height);
  const { data, width: w, height: h } = px;
  const far = (i: number) => Math.hypot(data[i * 4] - bg[0], data[i * 4 + 1] - bg[1], data[i * 4 + 2] - bg[2]);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < w * h; i += 7) if (data[i * 4 + 3] > 240) (sum += far(i)), n++;
  if (n && sum / n > 110) {
    const seen = new Uint8Array(w * h);
    const stack: number[] = [];
    const visit = (i: number) => {
      if (seen[i]) return;
      const a = data[i * 4 + 3];
      if (a > 40 && !(far(i) < 70 && a < 252)) return;
      seen[i] = 1;
      stack.push(i);
    };
    for (let x = 0; x < w; x++) visit(x), visit((h - 1) * w + x);
    for (let y = 0; y < h; y++) visit(y * w), visit(y * w + w - 1);
    for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] < 12) visit(i);
    while (stack.length) {
      const i = stack.pop()!;
      data[i * 4 + 3] = 0;
      const x = i % w;
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < w * (h - 1)) visit(i + w);
    }
  }
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3] / 255;
    if (a < 0.05 || a > 0.98) continue;
    for (let k = 0; k < 3; k++) data[i * 4 + k] = (data[i * 4 + k] - bg[k] * (1 - a)) / a;
  }
  g.putImageData(px, 0, 0);
  return c;
}
