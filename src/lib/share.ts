import { hexToHsl } from './colors';
import type { Item } from '../types';
import { capability, dataUrlToBlob, IS_ARTIFACT } from './platform';
import { garmentLayer } from './layers';
import { sortBySlot, scoreLabel } from './outfits';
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

/**
 * A 1080×1350 (4:5, the size social feeds show in full) flat-lay card of an outfit:
 * each piece cut out on a warm paper background, its name list, and the score.
 */
export async function renderOutfitCard(items: Item[], score: number, title?: string): Promise<string> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f5f2ed';
  g.fillRect(0, 0, W, H);

  const pieces = sortBySlot(items);
  const cols = pieces.length <= 4 ? 2 : 3;
  const rows = Math.ceil(pieces.length / cols);
  const top = 150;
  const areaH = 860;
  const cellW = (W - 120) / cols;
  const cellH = areaH / rows;
  for (let n = 0; n < pieces.length; n++) {
    const { canvas } = await garmentLayer(pieces[n]);
    // A lone piece on the last row spans the full width instead of leaving a hole.
    const lastAlone = n === pieces.length - 1 && pieces.length % cols === 1 && pieces.length > 1;
    const w = lastAlone ? cellW * cols : cellW;
    const cx = lastAlone ? W / 2 : 60 + (n % cols) * cellW + cellW / 2;
    const cy = top + Math.floor(n / cols) * cellH + cellH / 2;
    g.fillStyle = '#ebe5dc';
    const pad = 12;
    g.beginPath();
    g.roundRect(cx - w / 2 + pad, cy - cellH / 2 + pad, w - pad * 2, cellH - pad * 2, 28);
    g.fill();
    const s = Math.min((w - 90) / canvas.width, (cellH - 90) / canvas.height, (cellW - 60) / canvas.width);
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.16)';
    g.shadowBlur = 18;
    g.shadowOffsetY = 8;
    g.drawImage(canvas, cx - (canvas.width * s) / 2, cy - (canvas.height * s) / 2, canvas.width * s, canvas.height * s);
    g.restore();
  }

  g.fillStyle = '#191714';
  g.font = '600 64px "Iowan Old Style", Palatino, Georgia, serif';
  g.fillText(title || scoreLabel(score) + ' outfit', 60, 105);
  g.font = '600 30px -apple-system, "Segoe UI", Roboto, sans-serif';
  g.fillStyle = '#a9502b';
  g.fillText(`${Math.round(score * 100)} / 100`, W - 60 - g.measureText(`${Math.round(score * 100)} / 100`).width, 100);

  g.fillStyle = '#3a352f';
  g.font = '400 30px -apple-system, "Segoe UI", Roboto, sans-serif';
  let y = top + areaH + 70;
  for (const p of pieces) {
    if (y > H - 90) break;
    g.fillText(p.name, 60, y);
    y += 44;
  }
  g.fillStyle = '#7b736a';
  g.font = '700 24px "Iowan Old Style", Palatino, Georgia, serif';
  const mark = 'HANGER';
  g.fillText(mark, W - 60 - g.measureText(mark).width, H - 50);
  return c.toDataURL('image/jpeg', 0.92);
}

export async function shareOutfit(items: Item[], score: number, title?: string) {
  const img = await renderOutfitCard(items, score, title);
  await saveImage(img, 'hanger-outfit.jpg', 'My outfit');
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
export async function renderBoard(pieces: BoardPiece[], bg: readonly [string, string], flat = false): Promise<string> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  if (flat) {
    g.fillStyle = bg[0];
    g.fillRect(0, 0, W, H);
  } else {
    // Two soft lights in the outfit's colors that fade into the page, as on screen.
    g.fillStyle = hexToHsl(bg[0]).l < 0.5 ? '#000000' : '#f7f7f5';
    g.fillRect(0, 0, W, H);
    for (const [color, x, y] of [[bg[0], 0.4, 0.38], [bg[1], 0.6, 0.62]] as const) {
      const r = W * 0.62;
      const light = g.createRadialGradient(W * x, H * y, r * 0.2, W * x, H * y, r);
      light.addColorStop(0, color);
      light.addColorStop(1, `${color}00`);
      g.fillStyle = light;
      g.fillRect(0, 0, W, H);
    }
  }
  const dark = hexToHsl(bg[0]).l < 0.5;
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
  g.font = '700 24px -apple-system, "Segoe UI", Roboto, sans-serif';
  const mark = 'HANGER';
  g.fillText(mark, W - 48 - g.measureText(mark).width, H - 40);
  return c.toDataURL('image/jpeg', 0.92);
}
