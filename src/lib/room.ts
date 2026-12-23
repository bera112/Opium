import { reducedMotion } from './motion';

/**
 * Walking into a room: its wall color spreads from the tab you tapped. The new colors are
 * in place at once; only one circle grows behind the page, so it stays smooth on any phone.
 */
let running: Animation | undefined;
let clear: (() => void) | undefined;

export function enterRoom(room: string) {
  const root = document.documentElement;
  const before = root.dataset.room;
  if (before === room) return;
  running?.cancel();
  clear?.();
  const old = getComputedStyle(root).backgroundColor;
  root.dataset.room = room;
  if (!before || root.classList.contains('launching') || reducedMotion()) return;

  const w = window.innerWidth;
  const h = window.innerHeight;
  const from = document.querySelector('.tabs .tab.on')?.getBoundingClientRect();
  const x = from ? from.left + from.width / 2 : w / 2;
  const y = from ? from.top + from.height / 2 : h;
  const r = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
  const paint = document.createElement('div');
  paint.className = 'paint';
  paint.style.cssText = `left:${x - r}px;top:${y - r}px;width:${r * 2}px;height:${r * 2}px`;
  root.style.backgroundColor = old;
  root.classList.add('painting');
  document.body.append(paint);
  clear = () => {
    root.style.backgroundColor = '';
    root.classList.remove('painting');
    paint.remove();
    clear = undefined;
  };
  running = paint.animate([{ transform: 'scale(0.02)' }, { transform: 'scale(1)' }], { duration: 560, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' });
  running.onfinish = () => clear?.();
}

/** The browser's own bar takes the wall color, as a plain rgb() every browser reads. */
export function matchBrowserBar() {
  const c = document.createElement('canvas').getContext('2d');
  if (!c) return;
  c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${r}, ${g}, ${b})`);
}
