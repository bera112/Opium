import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BodyProfile, Item } from '../types';
import { GarmentSvg } from '../components/GarmentArt';
import { IS_ARTIFACT } from './platform';
import { relayed } from './ai';
import { cropToContent, cutOut } from './cutout';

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

const isDark = () => {
  const t = document.documentElement.getAttribute('data-theme');
  return t === 'dark' || (t !== 'light' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
};

/**
 * Draws a smooth, faceless dress-form figure (like a fashion sketch) and returns it
 * with its known body landmarks. Build changes the width; "curvy" narrows the waist
 * and widens the hips and bust.
 */
export function drawAvatar(profile: BodyProfile): { canvas: HTMLCanvasElement; body: Body } {
  const W = 480;
  const H = 960;
  const k = BUILD[profile.build];
  const curvy = profile.figure === 'curvy';
  const dark = isDark();
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  // Backdrop: a soft studio sweep that matches the app theme.
  const bg = g.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.5, H * 0.75);
  bg.addColorStop(0, dark ? '#1d1d1d' : '#faf7f2');
  bg.addColorStop(1, dark ? '#0b0b0b' : '#e7dfd3');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const floor = g.createRadialGradient(W / 2, 905, 10, W / 2, 905, 150);
  floor.addColorStop(0, dark ? 'rgba(0,0,0,0.45)' : 'rgba(60,40,20,0.18)');
  floor.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = floor;
  g.fillRect(0, 820, W, 140);

  const cx = W / 2;
  const sh = 76 * k * (curvy ? 0.95 : 1); // half shoulder width
  const hp = 58 * k * (curvy ? 1.14 : 1); // half hip width
  const wst = (curvy ? 40 : 48) * k; // half waist width
  const body: Body = {
    width: W,
    height: H,
    nose: { x: cx, y: 120 },
    shoulderL: { x: cx - sh, y: 215 },
    shoulderR: { x: cx + sh, y: 215 },
    hipL: { x: cx - hp * 0.8, y: 470 },
    hipR: { x: cx + hp * 0.8, y: 470 },
    kneeL: { x: cx - 40 * k, y: 680 },
    kneeR: { x: cx + 40 * k, y: 680 },
    ankleL: { x: cx - 34 * k, y: 870 },
    ankleR: { x: cx + 34 * k, y: 870 },
  };

  // Draw the figure on its own layer so it can be shaded as one smooth form.
  const f = document.createElement('canvas');
  f.width = W;
  f.height = H;
  const b = f.getContext('2d')!;
  b.fillStyle = profile.skin;
  b.strokeStyle = profile.skin;
  b.lineCap = 'round';
  b.lineJoin = 'round';
  /** A limb that tapers from width wa at a to wb at b, with rounded ends. */
  const limb = (a: P, z: P, wa: number, wb: number) => {
    const ang = Math.atan2(z.y - a.y, z.x - a.x) + Math.PI / 2;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    b.beginPath();
    b.moveTo(a.x + (dx * wa) / 2, a.y + (dy * wa) / 2);
    b.lineTo(z.x + (dx * wb) / 2, z.y + (dy * wb) / 2);
    b.arc(z.x, z.y, wb / 2, ang, ang + Math.PI);
    b.lineTo(a.x - (dx * wa) / 2, a.y - (dy * wa) / 2);
    b.arc(a.x, a.y, wa / 2, ang + Math.PI, ang + 2 * Math.PI);
    b.fill();
    // Round joints, drawn separately so the limb outline never leaves a gap at the knee or elbow.
    for (const [p, r] of [[a, wa / 2], [z, wb / 2]] as [P, number][]) {
      b.beginPath();
      b.arc(p.x, p.y, r, 0, Math.PI * 2);
      b.fill();
    }
  };
  // Legs: thigh, calf, foot
  for (const side of [-1, 1]) {
    const hipJ = { x: cx + side * hp * 0.52, y: 478 };
    const knee = side < 0 ? body.kneeL : body.kneeR;
    const ankle = side < 0 ? body.ankleL : body.ankleR;
    limb(hipJ, knee, 56 * k * (curvy ? 1.08 : 1), 34 * k);
    limb(knee, { x: (knee.x + ankle.x) / 2, y: 770 }, 34 * k, 32 * k);
    limb({ x: (knee.x + ankle.x) / 2, y: 770 }, ankle, 32 * k, 20 * k);
    b.beginPath();
    b.ellipse(ankle.x + side * 10, ankle.y + 16, 24 * k, 11, 0, 0, Math.PI * 2);
    b.fill();
    // Arms: upper arm, forearm, hand
    const shoulder = { x: cx + side * (sh - 8), y: 228 };
    const elbow = { x: cx + side * (sh + 20), y: 370 };
    const wrist = { x: cx + side * (sh + 28), y: 500 };
    limb(shoulder, elbow, 34 * k, 25 * k);
    limb(elbow, wrist, 25 * k, 17 * k);
    b.beginPath();
    b.ellipse(wrist.x + side * 2, wrist.y + 22, 11 * k, 22, side * 0.1, 0, Math.PI * 2);
    b.fill();
  }
  // Torso: shoulders, chest, waist, hips in one smooth outline.
  b.beginPath();
  b.moveTo(cx - 20, 182);
  b.quadraticCurveTo(cx - sh + 6, 190, cx - sh, 222);
  b.bezierCurveTo(cx - sh * 0.96, 280, cx - wst * (curvy ? 1.2 : 1.05), 300, cx - wst, 370);
  b.bezierCurveTo(cx - wst * 1.02, 410, cx - hp, 430, cx - hp, 478);
  b.quadraticCurveTo(cx - hp * 0.6, 520, cx, 512);
  b.quadraticCurveTo(cx + hp * 0.6, 520, cx + hp, 478);
  b.bezierCurveTo(cx + hp, 430, cx + wst * 1.02, 410, cx + wst, 370);
  b.bezierCurveTo(cx + wst * (curvy ? 1.2 : 1.05), 300, cx + sh * 0.96, 280, cx + sh, 222);
  b.quadraticCurveTo(cx + sh - 6, 190, cx + 20, 182);
  b.closePath();
  b.fill();
  // Neck and head
  b.beginPath();
  b.moveTo(cx - 17, 150);
  b.lineTo(cx - 19, 192);
  b.quadraticCurveTo(cx, 200, cx + 19, 192);
  b.lineTo(cx + 17, 150);
  b.fill();
  b.beginPath();
  b.ellipse(cx, 110, 40, 52, 0, 0, Math.PI * 2);
  b.fill();

  // Shading: darker at the edges, a soft highlight down the middle, like a lit dress form.
  b.globalCompositeOperation = 'source-atop';
  const side = b.createLinearGradient(cx - 150, 0, cx + 150, 0);
  side.addColorStop(0, 'rgba(0,0,0,0.22)');
  side.addColorStop(0.3, 'rgba(0,0,0,0.02)');
  side.addColorStop(0.45, 'rgba(255,255,255,0.10)');
  side.addColorStop(0.7, 'rgba(0,0,0,0.04)');
  side.addColorStop(1, 'rgba(0,0,0,0.26)');
  b.fillStyle = side;
  b.fillRect(0, 0, W, H);
  const top = b.createLinearGradient(0, 60, 0, 900);
  top.addColorStop(0, 'rgba(255,255,255,0.08)');
  top.addColorStop(1, 'rgba(0,0,0,0.10)');
  b.fillStyle = top;
  b.fillRect(0, 0, W, H);
  b.globalCompositeOperation = 'source-over';

  g.save();
  g.shadowColor = dark ? 'rgba(0,0,0,0.5)' : 'rgba(60,40,20,0.18)';
  g.shadowBlur = 18;
  g.shadowOffsetY = 6;
  g.drawImage(f, 0, 0);
  g.restore();
  return { canvas: c, body };
}

// ---------- Garment cut-outs ----------

/** Cut a garment out of its photo (shared with photo upload). */
function removeBackground(img: HTMLImageElement): HTMLCanvasElement | null {
  const scale = Math.min(1, 420 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0, c.width, c.height);
  const cut = cutOut(c);
  return cut && defringe(cut);
}

/** Drops the pale halo a cut-out keeps from its white studio background (shows up on dark stages). */
function defringe(c: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const d = ctx.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    if (a === 0 || a === 255) continue;
    const light = (px[i] + px[i + 1] + px[i + 2]) / 3;
    if (a < 110) px[i + 3] = 0;
    else if (light > 205) px[i + 3] = Math.round(a * 0.35);
  }
  ctx.putImageData(d, 0, 0);
  return c;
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
        // Store photos often lack CORS headers, so a tainted canvas falls back to the image relay.
        for (const src of [item.image, relayed(item.image)]) {
          if (!src) continue;
          try {
            const cut = removeBackground(await loadImage(src));
            if (cut) return { canvas: cut, fromPhoto: true };
          } catch {
            /* try the next source, then the illustration */
          }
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

/** Scale to a target width, keeping the photo's proportions, then nudge so the height stays within [minH, maxH]. */
function fit(img: HTMLCanvasElement, w: number, minH: number, maxH: number) {
  const ar = img.height / img.width;
  let h = w * ar;
  if (h < minH) h = minH;
  if (h > maxH) h = maxH;
  return { w: h / ar, h };
}

/**
 * Shoe photos often show a pair side by side. If there is a clear gap between two
 * shoes, return just one of them so each foot gets a single shoe.
 */
function singleShoe(img: HTMLCanvasElement): { shoe: HTMLCanvasElement; pair: boolean } {
  const w = img.width;
  const h = img.height;
  let data: Uint8ClampedArray;
  try {
    data = img.getContext('2d')!.getImageData(0, 0, w, h).data;
  } catch {
    return { shoe: img, pair: false };
  }
  const cols = new Array<number>(w).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 40) cols[x]++;
  // Look for an empty run of columns in the middle 25-75% of the width.
  let best = -1;
  let run = 0;
  for (let x = Math.floor(w * 0.25); x < w * 0.75; x++) {
    if (cols[x] <= h * 0.01) {
      run++;
      if (run >= 2) best = x;
    } else run = 0;
  }
  if (best < 0) return { shoe: img, pair: w / h < 1.25 };
  const cut = document.createElement('canvas');
  cut.width = best;
  cut.height = h;
  cut.getContext('2d')!.drawImage(img, 0, 0, best, h, 0, 0, best, h);
  return { shoe: cropToContent(cut), pair: false };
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
    const w = Math.max(hipW * 1.7, Math.min(hipW * 2.6, (h * img.width) / img.height));
    drawCentered(g, img, hips.x, waist, w, h);
  }

  const shoes = by('shoes');
  if (shoes) {
    const img = await layer(shoes);
    const { shoe, pair } = singleShoe(img);
    if (pair) {
      // Two shoes that overlap in the photo: draw them once, across both feet.
      const w = dist(body.ankleL, body.ankleR) + shoulderW * 0.4;
      const h = (w * shoe.height) / shoe.width;
      drawCentered(g, shoe, ankles.x, ankles.y - h * 0.62, w, h);
    } else {
      const w = shoulderW * 0.6;
      const h = Math.min((w * shoe.height) / shoe.width, torso * 0.5);
      const sw = (h * shoe.width) / shoe.height;
      // Most product shots face left; mirror one so they point outwards.
      drawCentered(g, shoe, body.ankleL.x - sw * 0.12, body.ankleL.y - h * 0.5, sw, h);
      drawCentered(g, shoe, body.ankleR.x + sw * 0.12, body.ankleR.y - h * 0.5, sw, h, true);
    }
  }

  const dress = by('dress');
  const top = by('top');
  const outer = by('outerwear');
  const neck = shoulders.y - torso * 0.14;
  // Garment photos include the sleeves, so the body of the garment is roughly 55-60% of its width.
  const topW = (shape: Item['shape']) => shoulderW * (shape === 'tee' ? 1.78 : 1.9);
  let innerW = 0;
  if (dress) {
    const img = await layer(dress);
    const h = (dress.shape === 'jumpsuit' ? ankles.y + torso * 0.04 : knees.y + (ankles.y - knees.y) * 0.25) - neck;
    const w = Math.max(shoulderW * 1.2, Math.min(shoulderW * 2.2, (h * img.width) / img.height));
    drawCentered(g, img, shoulders.x, neck, w, h);
    innerW = w;
  } else if (top) {
    const img = await layer(top);
    const { w, h } = fit(img, topW(top.shape), torso * 1.05, torso * 1.4);
    drawCentered(g, img, shoulders.x, neck, w, h);
    innerW = w;
  }
  if (outer) {
    const img = await layer(outer);
    const long = outer.shape === 'coat';
    const target = Math.max(shoulderW * 2.0, innerW * 1.06);
    const { w, h } = fit(img, target, torso * (long ? 1.75 : 1.1), torso * (long ? 2.2 : 1.45));
    if (top || dress) {
      // Wear it open: split down the middle so what's underneath shows.
      const gap = shoulderW * 0.28;
      const half = img.width / 2;
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.22)';
      g.shadowBlur = 10;
      g.shadowOffsetY = 3;
      g.drawImage(img, 0, 0, half, img.height, shoulders.x - w / 2 - gap / 2, neck, w / 2, h);
      g.drawImage(img, half, 0, half, img.height, shoulders.x + gap / 2, neck, w / 2, h);
      g.restore();
    } else drawCentered(g, img, shoulders.x, neck, w, h);
  }

  const acc = by('accessory');
  if (acc) {
    const img = await layer(acc);
    const headW = shoulderW * 0.6;
    if (acc.shape === 'cap' || acc.shape === 'beanie') {
      // Sit it on the head: the brim or cuff lands just above the eyes.
      const w = headW * (acc.shape === 'cap' ? 1.3 : 1.12);
      const h = Math.min((w * img.height) / img.width, headW * 1.0);
      const brim = body.nose.y - torso * (acc.shape === 'cap' ? 0.1 : 0.06);
      drawCentered(g, img, body.nose.x, brim - h, (h * img.width) / img.height, h);
    } else if (acc.shape === 'belt') {
      const w = hipW * 1.9;
      const h = Math.min(torso * 0.09, Math.max(torso * 0.05, (w * img.height) / img.width));
      drawCentered(g, img, hips.x, hips.y - torso * 0.16, w, h);
    } else if (acc.shape === 'scarf') {
      const { w, h } = fit(img, shoulderW * 0.8, torso * 0.5, torso * 0.9);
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
