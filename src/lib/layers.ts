import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Item } from '../types';
import { GarmentSvg } from '../components/GarmentArt';
import { relayed } from './ai';
import { drawingOf } from '../components/variants';
import { cropToContent, cutOut } from './cutout';
import { storeCut } from './storeCut';

/**
 * Garment layers for the outfit canvas and the share card: each piece cut out of its
 * photo (or drawn from its illustration) on a transparent background.
 */

export interface Layer {
  canvas: HTMLCanvasElement;
  fromPhoto: boolean;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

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
  const svg = renderToStaticMarkup(createElement(GarmentSvg, { shape: item.shape, color: item.color, size: 400, name: item.name })).replace(
    '<svg',
    '<svg xmlns="http://www.w3.org/2000/svg"',
  );
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 400;
  c.getContext('2d')!.drawImage(img, 0, 0, 400, 400);
  const cut = cropToContent(c);
  // A ring stays small next to a coat.
  const span = 4 * (drawingOf(item.shape, item.name).span ?? 0);
  if (cut.width >= span || cut.height >= span) return cut;
  const roomy = document.createElement('canvas');
  roomy.width = roomy.height = span;
  roomy.getContext('2d')!.drawImage(cut, (span - cut.width) / 2, span - cut.height);
  return roomy;
}

const layerCache = new Map<string, Promise<Layer>>();
export function garmentLayer(item: Item): Promise<Layer> {
  const key = `${item.id}:${item.image?.slice(-40) ?? item.color}`;
  let p = layerCache.get(key);
  if (!p) {
    p = (async () => {
      if (item.image) {
        const clean = relayed(item.image) && (await storeCut(item.image));
        if (clean) {
          const img = await loadImage(clean);
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d')!.drawImage(img, 0, 0);
          return { canvas: c, fromPhoto: true };
        }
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


