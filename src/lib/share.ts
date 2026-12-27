import { hexToHsl } from './colors';
import type { Item } from '../types';
import { capability, dataUrlToBlob, IS_ARTIFACT } from './platform';
import { garmentLayer, loadImage } from './layers';
import grain from '../assets/grain.webp';
import { sits, wardrobeLayout } from './board';
import { sortBySlot } from './outfits';
import { IS_NATIVE, shareFile } from './native';

type Downloads = { save(r: { filename: string; data: Blob }): Promise<unknown> };

/** Save or share an image: artifact downloads, the iPhone share sheet, or a plain download. */
export async function saveImage(src: string, filename = 'hanger.jpg', title = 'Hanger'): Promise<void> {
  const blob = src.startsWith('data:') ? dataUrlToBlob(src) : await (await fetch(src)).blob();
  if (IS_ARTIFACT) {
    const dl = await capability<Downloads>('downloads');
    // If the page can't save files, fall through to a plain download.
    if (dl && (await dl.save({ filename, data: blob }).then(() => true, () => false))) return;
  }
  if (IS_NATIVE && !IS_ARTIFACT) {
    await shareFile(blob, filename, title);
    return;
  }
  try {
    const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return;
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** The hook a piece hangs from, as drawn in the app: a 30×34 drawing, with clips for trousers. */
function drawHook(g: CanvasRenderingContext2D, cx: number, y: number, h: number, clips: boolean, color: string) {
  g.save();
  g.translate(cx - (h * 15) / 34, y);
  g.scale(h / 34, h / 34);
  g.strokeStyle = color;
  g.lineWidth = 2.4;
  g.lineCap = g.lineJoin = 'round';
  g.stroke(new Path2D(`M15 ${clips ? 25 : 34}V21c0-3.5 6-4 6-10a6 6 0 0 0-12 0`));
  if (clips) g.stroke(new Path2D('M0 25h30M3 24v10M27 24v10'));
  g.restore();
}

/** A 1080×1350 picture (4:5, the size social feeds show in full) of the outfit hanging in the wardrobe, in the theme you use. */
export async function renderOutfitCard(items: Item[], title?: string): Promise<string> {
  const W = 1080;
  const H = 1350;
  const light = document.documentElement.dataset.theme === 'light';
  const ink = light ? '#0f2e2a' : '#ffffff';
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = light ? '#c3e3dd' : '#1f5c54';
  g.fillRect(0, 0, W, H);
  const [boards] = await Promise.all([loadImage(grain).catch(() => null), document.fonts?.load('700 40px Unbounded').catch(() => null)]);
  if (boards) {
    const h = W * (boards.height / boards.width);
    for (let y = 0; y < H; y += h) g.drawImage(boards, 0, y, W, h);
  }

  // The look takes the top; its name and ours share the strip below.
  const top = 24;
  const tall = 1176;
  const left = 34;
  const wide = W - 2 * left;
  const { places, rails, shelves, from } = wardrobeLayout(items);
  const at = (y: number) => top + (y / 100) * tall;
  const shade = (blur: number, dy: number, a: number) => Object.assign(g, { shadowColor: `rgba(6,26,24,${a})`, shadowBlur: blur, shadowOffsetY: dy });
  const bar = (x: number, y: number, w: number, h: number, stops: [number, string][]) => {
    const fill = g.createLinearGradient(0, y, 0, y + h);
    for (const [k, color] of stops) fill.addColorStop(k, color);
    g.save();
    shade(20, 12, 0.3);
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
    g.restore();
  };
  for (const r of rails) bar(r.x ? left + (r.x / 100) * wide : 0, at(r.y), r.w === 100 || r.x ? W : left + (r.w / 100) * wide, 15, light ? [[0, '#ffffff'], [0.55, '#a9bab8'], [1, '#6d8280']] : [[0, '#f4f8f7'], [0.55, '#b4c3c1'], [1, '#7f9391']]);
  for (const y of shelves) bar(left + (from / 100) * wide, at(y), W, 28, light ? [[0, '#ffffff'], [0.27, '#ffffff'], [0.28, '#a9cdc7'], [1, '#a9cdc7']] : [[0, '#6fa8a0'], [0.27, '#6fa8a0'], [0.28, '#3f7f77'], [1, '#3f7f77']]);

  for (const p of sortBySlot(items).sort((a, b) => (places[a.id]?.z ?? 0) - (places[b.id]?.z ?? 0))) {
    const b = places[p.id];
    if (!b) continue;
    const { canvas } = await garmentLayer(p);
    const stands = sits(p);
    const drop = stands ? 0 : 44;
    const [bx, by, bw, bh] = [left + (b.x / 100) * wide, at(b.y) + drop, (b.w / 100) * wide, (b.h / 100) * tall - drop];
    const s = Math.min(bw / canvas.width, bh / canvas.height);
    const [w, h] = [canvas.width * s, canvas.height * s];
    if (!stands) drawHook(g, bx + bw / 2, by - drop - 8, drop + 16, p.category === 'bottom', light ? '#7f9391' : '#d5dfdd');
    g.save();
    shade(30, 14, 0.38);
    g.drawImage(canvas, bx + (bw - w) / 2, stands ? by + bh - h + 3 : by, w, h);
    g.restore();
  }

  g.fillStyle = ink;
  g.textBaseline = 'alphabetic';
  const font = (px: number) => `700 ${px}px Unbounded, -apple-system, "Segoe UI", sans-serif`;
  g.font = font(30);
  const mark = g.measureText('Hanger').width;
  g.globalAlpha = title ? 0.75 : 1;
  g.fillText('Hanger', title ? W - 60 - mark : (W - mark) / 2, H - 62);
  g.globalAlpha = 1;
  if (title) {
    let px = 44;
    const room = W - 180 - mark;
    for (g.font = font(px); px > 26 && g.measureText(title).width > room; ) g.font = font((px -= 2));
    let text = title;
    while (text.length > 4 && g.measureText(text).width > room) text = `${text.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
    g.fillText(text, 60, H - 60);
  }
  return c.toDataURL('image/jpeg', 0.92);
}

export async function shareOutfit(items: Item[], title?: string) {
  await saveImage(await renderOutfitCard(items, title), 'hanger-outfit.jpg', title ?? 'My outfit');
}

export interface BoardPiece {
  item: Item;
  /** Box on the 4:5 board, in percent. */
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
}

/** The Style it board exactly as arranged: same board colour, same positions, 1080×1350. */
export async function renderBoard(pieces: BoardPiece[], bg: string, wood = false, ratio = 1.25): Promise<string> {
  const W = 1080;
  const H = Math.round(W * Math.min(1.6, Math.max(0.9, ratio)));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  if (wood) {
    const boards = await loadImage(grain).catch(() => null);
    if (boards) g.drawImage(boards, 0, 0, W, W * (boards.height / boards.width));
  }
  const dark = hexToHsl(bg).l < 0.5;
  for (const p of [...pieces].sort((a, b) => a.z - b.z)) {
    const { canvas } = await garmentLayer(p.item);
    const bw = (p.w / 100) * W;
    const bh = (p.h / 100) * H;
    const s = Math.min(bw / canvas.width, bh / canvas.height);
    const dw = canvas.width * s;
    const dh = canvas.height * s;
    g.save();
    g.shadowColor = dark ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.16)';
    g.shadowBlur = 24;
    g.shadowOffsetY = 10;
    g.drawImage(canvas, (p.x / 100) * W + (bw - dw) / 2, (p.y / 100) * H + (bh - dh) / 2, dw, dh);
    g.restore();
  }
  g.fillStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)';
  await document.fonts?.load('700 24px Unbounded').catch(() => null);
  g.font = '700 24px Unbounded, -apple-system, "Segoe UI", sans-serif';
  const mark = 'Hanger';
  g.fillText(mark, W - 48 - g.measureText(mark).width, H - 40);
  return c.toDataURL('image/jpeg', 0.92);
}
