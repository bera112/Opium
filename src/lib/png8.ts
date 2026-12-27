/**
 * Writes a cut-out as a 256-color PNG with soft edges. Safari can't write WebP, and a full-color
 * PNG of a sweater is so big it had to be shrunk to a blur to be stored; this one is about a third
 * of the size and looks the same.
 */
const COLORS = 255; // plus one fully transparent entry

interface Box {
  keys: number[];
  count: number;
}

const parts = [
  { at: 13, size: 31, k: 1 },
  { at: 8, size: 31, k: 1.4 },
  { at: 3, size: 31, k: 0.8 },
  { at: 0, size: 7, k: 1.2 },
];
const part = (key: number, i: number) => (key >> parts[i].at) & parts[i].size;

/** Median cut over color and transparency. Returns the palette (RGBA) and each pixel's entry. */
export function quantize(data: Uint8ClampedArray): { palette: Uint8Array; index: Uint8Array } {
  const N = 1 << 18;
  const count = new Uint32Array(N);
  const sums = new Float64Array(N * 4);
  const px = data.length / 4;
  const keyOf = (i: number) => ((data[i] >> 3) << 13) | ((data[i + 1] >> 3) << 8) | ((data[i + 2] >> 3) << 3) | (data[i + 3] >= 250 ? 7 : Math.min(6, data[i + 3] >> 5));
  for (let p = 0; p < px; p++) {
    const i = p * 4;
    if (data[i + 3] < 6) continue;
    const k = keyOf(i);
    count[k]++;
    for (let c = 0; c < 4; c++) sums[k * 4 + c] += data[i + c];
  }
  const all: number[] = [];
  let total = 0;
  for (let k = 0; k < N; k++) if (count[k]) all.push(k), (total += count[k]);
  /** The widest side of a box, and how much splitting it would help. */
  const side = (b: Box) => {
    let best = { i: 0, w: -1 };
    for (let i = 0; i < 4; i++) {
      let lo = 99;
      let hi = -1;
      for (const k of b.keys) {
        const v = part(k, i);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      const w = ((hi - lo) / parts[i].size) * parts[i].k;
      if (w > best.w) best = { i, w };
    }
    return { ...best, gain: best.w * Math.sqrt(b.count) };
  };
  const boxes = all.length ? [{ keys: all, count: total }].map((b) => ({ ...b, ...side(b) })) : [];
  while (boxes.length < COLORS) {
    let at = -1;
    for (let i = 0; i < boxes.length; i++) if (boxes[i].keys.length > 1 && (at < 0 || boxes[i].gain > boxes[at].gain)) at = i;
    if (at < 0) break;
    const b = boxes[at];
    b.keys.sort((x, y) => part(x, b.i) - part(y, b.i));
    let run = 0;
    let cut = 1;
    for (; cut < b.keys.length - 1; cut++) if ((run += count[b.keys[cut - 1]]) >= b.count / 2) break;
    const make = (keys: number[]) => {
      const box = { keys, count: keys.reduce((n, k) => n + count[k], 0) };
      return { ...box, ...side(box) };
    };
    boxes.splice(at, 1, make(b.keys.slice(0, cut)), make(b.keys.slice(cut)));
  }
  const palette = new Uint8Array((boxes.length + 1) * 4);
  const entry = new Uint8Array(N);
  boxes.forEach((b, n) => {
    const s = [0, 0, 0, 0];
    for (const k of b.keys) {
      entry[k] = n + 1;
      for (let c = 0; c < 4; c++) s[c] += sums[k * 4 + c];
    }
    for (let c = 0; c < 4; c++) palette[(n + 1) * 4 + c] = Math.round(s[c] / b.count);
  });
  const index = new Uint8Array(px);
  for (let p = 0; p < px; p++) if (data[p * 4 + 3] >= 6) index[p] = entry[keyOf(p * 4)];
  return { palette, index };
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(body.length + 12);
  const v = new DataView(out.buffer);
  v.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  let c = 0xffffffff;
  for (let i = 4; i < body.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  v.setUint32(body.length + 8, (c ^ 0xffffffff) >>> 0);
  return out;
}

/** The PNG's bytes. Needs CompressionStream (iOS 16.4 and later); throws without it. */
export async function png8(data: Uint8ClampedArray, w: number, h: number): Promise<Uint8Array> {
  const { palette, index } = quantize(data);
  const n = palette.length / 4;
  const rgb = new Uint8Array(n * 3);
  const alpha = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    rgb.set(palette.subarray(i * 4, i * 4 + 3), i * 3);
    alpha[i] = palette[i * 4 + 3];
  }
  const rows = new Uint8Array((w + 1) * h);
  for (let y = 0; y < h; y++) rows.set(index.subarray(y * w, (y + 1) * w), y * (w + 1) + 1);
  const packed = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const head = new Uint8Array(13);
  const v = new DataView(head.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  head.set([8, 3, 0, 0, 0], 8);
  const pieces = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('PLTE', rgb), chunk('tRNS', alpha), chunk('IDAT', packed), chunk('IEND', new Uint8Array())];
  const out = new Uint8Array(pieces.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of pieces) out.set(p, at), (at += p.length);
  return out;
}

export async function png8Url(c: HTMLCanvasElement): Promise<string> {
  const bytes = await png8(c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(s)}`;
}
