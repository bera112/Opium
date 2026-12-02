import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BodyProfile, Item } from '../types';
import { GarmentSvg } from '../components/GarmentArt';
import { IS_ARTIFACT } from './platform';

async function loadBase64(url: string): Promise<Uint8Array> {
  const text = (await (await fetch(url)).text()).trim();
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * On-device virtual try-on.
 * 1. Find the body (shoulders, hips, knees, ankles) with MediaPipe Pose, or use a drawn avatar.
 * 2. Cut each garment out of its photo (or use its illustration).
 * 3. Scale and place every garment on the body, back-to-front.
 * Nothing leaves the device.
 */

interface P {
  x: number;
  y: number;
}
export interface Body {
  width: number;
  height: number;
  nose: P;
  shoulderL: P; // image-left
  shoulderR: P;
  hipL: P;
  hipR: P;
  kneeL: P;
  kneeR: P;
  ankleL: P;
  ankleR: P;
}

interface Layer {
  canvas: HTMLCanvasElement;
  fromPhoto: boolean;
}

const asset = (p: string) => `${import.meta.env.BASE_URL}${p}`;

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

// ---------- Pose detection ----------

type Landmarker = { detect: (img: HTMLImageElement | HTMLCanvasElement) => { landmarks: { x: number; y: number; visibility?: number }[][] } };
let landmarker: Promise<Landmarker> | null = null;

function getLandmarker(): Promise<Landmarker> {
  landmarker ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(new URL(asset('mediapipe'), location.href).href);
    return (await PoseLandmarker.createFromOptions(fileset, {
      baseOptions: IS_ARTIFACT
        ? // Artifact hosting can't serve .task files, so the artifact build ships the model as base64 text.
          { modelAssetBuffer: await loadBase64(asset('models/pose_landmarker_lite.b64.txt')) }
        : { modelAssetPath: new URL(asset('models/pose_landmarker_lite.task'), location.href).href },
      runningMode: 'IMAGE',
      numPoses: 1,
    })) as unknown as Landmarker;
  })();
  landmarker.catch(() => (landmarker = null));
  return landmarker;
}

export async function detectBody(img: HTMLImageElement | HTMLCanvasElement): Promise<Body> {
  const lm = await getLandmarker();
  const pts = lm.detect(img).landmarks[0];
  if (!pts) throw new Error("I couldn't find a person in that photo. Use a head-to-toe photo, standing and facing the camera.");
  const w = img.width;
  const h = img.height;
  const at = (i: number): P => ({ x: pts[i].x * w, y: pts[i].y * h });
  const pair = (a: number, b: number): [P, P] => {
    const pa = at(a);
    const pb = at(b);
    return pa.x <= pb.x ? [pa, pb] : [pb, pa];
  };
  const visible = [27, 28].every((i) => (pts[i].visibility ?? 1) > 0.3 && pts[i].y < 1.02);
  if (!visible) throw new Error('Your feet seem to be cut off. A head-to-toe photo gives the best fit.');
  const [shoulderL, shoulderR] = pair(11, 12);
  const [hipL, hipR] = pair(23, 24);
  const [kneeL, kneeR] = pair(25, 26);
  const [ankleL, ankleR] = pair(27, 28);
  return { width: w, height: h, nose: at(0), shoulderL, shoulderR, hipL, hipR, kneeL, kneeR, ankleL, ankleR };
}

// ---------- Avatar ----------

const BUILD = { slim: 0.86, regular: 1, broad: 1.16 };

/** Draws a simple mannequin and returns it with its (known) body landmarks. */
export function drawAvatar(profile: BodyProfile): { canvas: HTMLCanvasElement; body: Body } {
  const W = 480;
  const H = 960;
  const k = BUILD[profile.build];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#f3eee7');
  bg.addColorStop(1, '#e4dccf');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,0.08)';
  g.beginPath();
  g.ellipse(W / 2, 905, 120, 18, 0, 0, Math.PI * 2);
  g.fill();

  const cx = W / 2;
  const sh = 78 * k; // half shoulder width
  const hp = 60 * k; // half hip width
  const body: Body = {
    width: W,
    height: H,
    nose: { x: cx, y: 120 },
    shoulderL: { x: cx - sh, y: 215 },
    shoulderR: { x: cx + sh, y: 215 },
    hipL: { x: cx - hp * 0.8, y: 470 },
    hipR: { x: cx + hp * 0.8, y: 470 },
    kneeL: { x: cx - 42 * k, y: 680 },
    kneeR: { x: cx + 42 * k, y: 680 },
    ankleL: { x: cx - 38 * k, y: 870 },
    ankleR: { x: cx + 38 * k, y: 870 },
  };
  g.fillStyle = profile.skin;
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 2;
  const limb = (a: P, b: P, w: number) => {
    g.lineCap = 'round';
    g.lineWidth = w;
    g.strokeStyle = profile.skin;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  };
  // legs
  limb({ x: cx - 34 * k, y: 470 }, body.kneeL, 46 * k);
  limb(body.kneeL, body.ankleL, 36 * k);
  limb({ x: cx + 34 * k, y: 470 }, body.kneeR, 46 * k);
  limb(body.kneeR, body.ankleR, 36 * k);
  // arms
  limb({ x: cx - sh + 10, y: 230 }, { x: cx - sh - 26, y: 380 }, 30 * k);
  limb({ x: cx - sh - 26, y: 380 }, { x: cx - sh - 34, y: 505 }, 25 * k);
  limb({ x: cx + sh - 10, y: 230 }, { x: cx + sh + 26, y: 380 }, 30 * k);
  limb({ x: cx + sh + 26, y: 380 }, { x: cx + sh + 34, y: 505 }, 25 * k);
  // torso
  g.fillStyle = profile.skin;
  g.beginPath();
  g.moveTo(cx - sh, 205);
  g.quadraticCurveTo(cx, 190, cx + sh, 205);
  g.lineTo(cx + sh * 0.78, 360);
  g.lineTo(cx + hp, 480);
  g.lineTo(cx - hp, 480);
  g.lineTo(cx - sh * 0.78, 360);
  g.closePath();
  g.fill();
  // neck + head
  g.fillRect(cx - 18, 150, 36, 60);
  g.beginPath();
  g.ellipse(cx, 112, 46, 56, 0, 0, Math.PI * 2);
  g.fill();
  // feet
  for (const a of [body.ankleL, body.ankleR]) {
    g.beginPath();
    g.ellipse(a.x + (a === body.ankleL ? -8 : 8), a.y + 14, 26 * k, 12, 0, 0, Math.PI * 2);
    g.fill();
  }
  return { canvas: c, body };
}

// ---------- Garment cut-outs ----------

function cropToContent(src: HTMLCanvasElement): HTMLCanvasElement {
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
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/**
 * Removes a plain studio-style background by flood-filling from the image border.
 * Returns null when the background is too busy to separate (e.g. a lifestyle photo).
 */
function removeBackground(img: HTMLImageElement): HTMLCanvasElement | null {
  const scale = Math.min(1, 420 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, c.width, c.height);
  let px: ImageData;
  try {
    px = g.getImageData(0, 0, c.width, c.height);
  } catch {
    return null; // cross-origin image without CORS
  }
  const { data, width: w, height: h } = px;
  const bg = new Uint8Array(w * h);
  const queue: number[] = [];
  const near = (i: number, r: number, gg: number, b: number) => {
    const dr = data[i * 4] - r;
    const dg = data[i * 4 + 1] - gg;
    const db = data[i * 4 + 2] - b;
    return dr * dr + dg * dg + db * db < 34 * 34;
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
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) data[i * 4 + 3] = 0;
    else kept++;
  }
  const share = kept / (w * h);
  if (share < 0.08 || share > 0.85) return null;
  g.putImageData(px, 0, 0);
  return cropToContent(c);
}

async function illustration(item: Item): Promise<HTMLCanvasElement> {
  const svg = renderToStaticMarkup(createElement(GarmentSvg, { shape: item.shape, color: item.color, size: 400 })).replace(
    '<svg',
    '<svg xmlns="http://www.w3.org/2000/svg"',
  );
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 400;
  c.getContext('2d')!.drawImage(img, 0, 0, 400, 400);
  return cropToContent(c);
}

const layerCache = new Map<string, Promise<Layer>>();
export function garmentLayer(item: Item): Promise<Layer> {
  const key = `${item.id}:${item.image?.slice(-40) ?? item.color}`;
  let p = layerCache.get(key);
  if (!p) {
    p = (async () => {
      if (item.image) {
        try {
          const cut = removeBackground(await loadImage(item.image));
          if (cut) return { canvas: cut, fromPhoto: true };
        } catch {
          /* fall through to the illustration */
        }
      }
      return { canvas: await illustration(item), fromPhoto: false };
    })();
    layerCache.set(key, p);
  }
  return p;
}

/** PNG data URL of a garment (photo or illustration), used for AI try-on. */
export async function garmentImageForAI(item: Item): Promise<string> {
  if (item.image) return item.image;
  return (await illustration(item)).toDataURL('image/png');
}

// ---------- Compositing ----------

const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

function drawCentered(g: CanvasRenderingContext2D, img: HTMLCanvasElement, cx: number, top: number, w: number, h: number, flip = false) {
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.18)';
  g.shadowBlur = 8;
  g.shadowOffsetY = 3;
  if (flip) {
    g.translate(cx, 0);
    g.scale(-1, 1);
    g.drawImage(img, -w / 2, top, w, h);
  } else g.drawImage(img, cx - w / 2, top, w, h);
  g.restore();
}

/** Fit by width, but keep the height within [minH, maxH]. */
function sizeBy(img: HTMLCanvasElement, w: number, minH: number, maxH: number) {
  const h = Math.max(minH, Math.min(maxH, (w * img.height) / img.width));
  return { w, h };
}

export async function composeOutfit(base: HTMLCanvasElement | HTMLImageElement, body: Body, items: Item[]): Promise<{ canvas: HTMLCanvasElement; usedIllustrations: boolean }> {
  const out = document.createElement('canvas');
  out.width = body.width;
  out.height = body.height;
  const g = out.getContext('2d')!;
  g.drawImage(base, 0, 0, body.width, body.height);

  const shoulders = mid(body.shoulderL, body.shoulderR);
  const hips = mid(body.hipL, body.hipR);
  const shoulderW = dist(body.shoulderL, body.shoulderR);
  const hipW = Math.max(dist(body.hipL, body.hipR), shoulderW * 0.6);
  const torso = hips.y - shoulders.y;
  const knees = mid(body.kneeL, body.kneeR);
  const ankles = mid(body.ankleL, body.ankleR);
  const by = (c: Item['category']) => items.find((i) => i.category === c);
  let usedIllustrations = false;
  const layer = async (i: Item) => {
    const l = await garmentLayer(i);
    if (!l.fromPhoto) usedIllustrations = true;
    return l.canvas;
  };

  const bottom = by('bottom');
  if (bottom) {
    const img = await layer(bottom);
    const waist = hips.y - torso * 0.12;
    const end = bottom.shape === 'shorts' ? knees.y - (knees.y - hips.y) * 0.15 : bottom.shape === 'skirt' ? knees.y + (ankles.y - knees.y) * 0.35 : ankles.y + torso * 0.04;
    const h = end - waist;
    const w = Math.max(hipW * 1.9, Math.min(hipW * 3.2, (h * img.width) / img.height));
    drawCentered(g, img, hips.x, waist, w, h);
  }

  const shoes = by('shoes');
  if (shoes) {
    const img = await layer(shoes);
    const w = shoulderW * 0.62;
    const h = (w * img.height) / img.width;
    // Most product shots face left; mirror one so they point outwards.
    drawCentered(g, img, body.ankleL.x - w * 0.12, body.ankleL.y - h * 0.45, w, h);
    drawCentered(g, img, body.ankleR.x + w * 0.12, body.ankleR.y - h * 0.45, w, h, true);
  }

  const dress = by('dress');
  const top = by('top');
  const outer = by('outerwear');
  const neck = shoulders.y - torso * 0.14;
  if (dress) {
    const img = await layer(dress);
    const h = knees.y + (ankles.y - knees.y) * 0.25 - neck;
    const w = Math.max(shoulderW * 1.3, Math.min(shoulderW * 2.4, (h * img.width) / img.height));
    drawCentered(g, img, shoulders.x, neck, w, h);
  } else if (top) {
    const img = await layer(top);
    const { w, h } = sizeBy(img, shoulderW * (top.shape === 'tee' ? 2.05 : 2.25), torso * 1.12, torso * 1.45);
    drawCentered(g, img, shoulders.x, neck, w, h);
  }
  if (outer) {
    const img = await layer(outer);
    const long = outer.shape === 'coat';
    const { w, h } = sizeBy(img, shoulderW * 2.35, torso * (long ? 1.7 : 1.15), torso * (long ? 2.1 : 1.5));
    if (top || dress) {
      // Wear it open: split down the middle so what's underneath shows.
      const gap = shoulderW * 0.32;
      const half = img.width / 2;
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.2)';
      g.shadowBlur = 8;
      g.drawImage(img, 0, 0, half, img.height, shoulders.x - w / 2 - gap / 2, neck, w / 2, h);
      g.drawImage(img, half, 0, half, img.height, shoulders.x + gap / 2, neck, w / 2, h);
      g.restore();
    } else drawCentered(g, img, shoulders.x, neck, w, h);
  }

  const acc = by('accessory');
  if (acc) {
    const img = await layer(acc);
    const headW = shoulderW * 0.62;
    if (acc.shape === 'cap' || acc.shape === 'beanie') {
      const w = headW * (acc.shape === 'cap' ? 1.35 : 1.1);
      const h = (w * img.height) / img.width;
      drawCentered(g, img, body.nose.x, body.nose.y - torso * 0.42, w, h);
    } else if (acc.shape === 'scarf') {
      const { w, h } = sizeBy(img, shoulderW * 0.75, torso * 0.7, torso * 1.1);
      drawCentered(g, img, shoulders.x, neck - torso * 0.02, w, h);
    } else {
      const w = shoulderW * 0.7;
      const h = (w * img.height) / img.width;
      drawCentered(g, img, body.hipR.x + shoulderW * 0.55, hips.y - h * 0.2, w, h);
    }
  }
  return { canvas: out, usedIllustrations };
}

/** Loads a person photo, normalises its size and finds the body. */
export async function preparePhoto(dataUrl: string): Promise<{ canvas: HTMLCanvasElement; body: Body }> {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, 1100 / img.height);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return { canvas: c, body: await detectBody(c) };
}
