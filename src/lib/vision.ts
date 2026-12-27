import type { Shape } from '../types';

/** What the on-device models see in a photo: where the garment is, and what it probably is. */
export interface Seen {
  /** 320×320 garment mask, 0 to 255. */
  mask?: Uint8ClampedArray;
  /** How likely each type is. */
  odds: Odds;
}
export type Odds = Map<Shape, number>;

const GROUPS: [string, Shape[]][] = [
  ['dress', ['dress', 'jumpsuit']],
  ['hat', ['beanie', 'cap']],
  ['longsleeve', ['knit', 'shirt', 'hoodie', 'cardigan', 'blouse']],
  ['other', ['bag', 'scarf', 'belt']],
  ['outwear', ['jacket', 'coat', 'blazer', 'cardigan', 'hoodie']],
  ['pants', ['jeans', 'trousers']],
  ['shirt', ['shirt', 'blouse']],
  ['shoes', ['sneakers', 'boots', 'dressShoes', 'heels', 'flats', 'sandals']],
  ['shorts', ['shorts']],
  ['skirt', ['skirt']],
  ['t-shirt', ['tee', 'blouse']],
];
const ORDER: Shape[] = ['bag', 'beanie', 'belt', 'blazer', 'blouse', 'boots', 'cap', 'cardigan', 'coat', 'dress', 'dressShoes', 'flats', 'heels', 'hoodie', 'jacket', 'jeans', 'jumpsuit', 'knit', 'sandals', 'scarf', 'shirt', 'shorts', 'skirt', 'sneakers', 'tee', 'trousers'];

/** The broad kind (reliable) shares its odds among the exact types (less sure). */
export function shapeOdds(group: ArrayLike<number>, shape: ArrayLike<number>): Odds {
  const score: Odds = new Map();
  GROUPS.forEach(([, shapes], g) => {
    const sum = shapes.reduce((t, s) => t + shape[ORDER.indexOf(s)], 0) || 1;
    for (const s of shapes) score.set(s, (score.get(s) ?? 0) + (group[g] * shape[ORDER.indexOf(s)]) / sum);
  });
  return score;
}

/** The likely types, best first. Several looks at the same piece (in its photo, then cut out) count together. */
export function rankShapes(looks: Odds[], n = 3): Shape[] {
  const sum: Odds = new Map();
  for (const l of looks) for (const [s, v] of l) sum.set(s, (sum.get(s) ?? 0) + v);
  return [...sum].sort((a, b) => b[1] - a[1]).slice(0, n).map(([s]) => s);
}

let worker: Worker | null | undefined;
let next = 0;
const waiting = new Map<number, (s: Seen | null) => void>();

function start(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; error?: string; mask?: Uint8ClampedArray; group: Float32Array; shape: Float32Array }>) => {
      const { id, error, mask, group, shape } = e.data;
      waiting.get(id)?.(error ? null : { mask, odds: shapeOdds(group, shape) });
      waiting.delete(id);
    };
    worker.onerror = () => {
      worker = null;
      waiting.forEach((done) => done(null));
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

const pixels = (src: HTMLCanvasElement, size: number, fit: boolean) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, size, size);
  const k = fit ? size / Math.max(src.width, src.height) : 0;
  const w = fit ? src.width * k : size;
  const h = fit ? src.height * k : size;
  g.drawImage(src, (size - w) / 2, (size - h) / 2, w, h);
  return g.getImageData(0, 0, size, size).data;
};

/** Looks at a photo on the device. Null when the models can't run here; the app then works without them. */
export function look(src: HTMLCanvasElement, wantMask: boolean): Promise<Seen | null> {
  const w = start();
  if (!w) return Promise.resolve(null);
  const id = next++;
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      waiting.delete(id);
      resolve(null);
    }, 45_000);
    waiting.set(id, (s) => {
      window.clearTimeout(timer);
      resolve(s);
    });
    w.postMessage({ id, photo: wantMask ? pixels(src, 320, false) : undefined, square: pixels(src, 224, true) });
  });
}
