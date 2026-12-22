import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import type { Item } from '../types';

/**
 * The light behind the app. It starts as the lime glow of the opening scene and takes
 * on the colors of whatever is on screen. Screens lay a claim on it; the newest claim
 * wins, and closing a screen hands the light back to the one underneath.
 */
export type Light = readonly [string, string];
const LIME: Light = ['#8fd12c', '#2fae6a'];

const claims: { id: object; light: Light }[] = [];
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const top = () => claims[claims.length - 1]?.light ?? LIME;

export const useLight = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), top);

const sat = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return Math.max(r, g, b) - Math.min(r, g, b);
};

/** The two liveliest colors. Black, white and grey give no light, so lime steps in. */
export function lightOf(colors: string[]): Light {
  const lively = [...new Set(colors)].filter((c) => /^#[0-9a-f]{6}/i.test(c) && sat(c) > 50).sort((a, b) => sat(b) - sat(a));
  return [lively[0] ?? LIME[0], lively[1] ?? (lively[0] ? lively[0] : LIME[1])];
}

function claim(id: object, light: Light | null) {
  const at = claims.findIndex((c) => c.id === id);
  if (!light) {
    if (at >= 0) claims.splice(at, 1);
  } else if (at < 0) claims.push({ id, light });
  else if (claims[at].light.join() === light.join()) return;
  else claims[at].light = light;
  tell();
}

/** Light the room in these pieces' colors while this component is on screen. */
export function useAura(items: Item[] | null) {
  const id = useRef({}).current;
  const key = items?.map((i) => i.color).join() ?? '';
  useEffect(() => claim(id, items?.length ? lightOf(items.map((i) => i.color)) : null), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => claim(id, null), [id]);
}

/** In a grid the light takes the colors in the middle of the screen whenever you stop scrolling. */
export function useGridAura(ref: RefObject<HTMLElement>, layoutKey: string) {
  const id = useRef({}).current;
  useEffect(() => {
    let timer = 0;
    const read = () => {
      const mid = innerHeight * 0.45;
      const near = Array.from(ref.current?.querySelectorAll<HTMLElement>('.art') ?? [])
        .map((el) => ({ el, d: Math.abs(el.getBoundingClientRect().top + el.clientHeight / 2 - mid) }))
        .filter((x) => x.d < 170)
        .map((x) => x.el.style.getPropertyValue('--item').trim());
      claim(id, near.length ? lightOf(near) : null);
    };
    // Once the page settles: recoloring the whole backdrop mid-scroll costs frames.
    const on = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 160);
    };
    read();
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      window.removeEventListener('scroll', on);
      window.clearTimeout(timer);
    };
  }, [ref, id, layoutKey]);
  useEffect(() => () => claim(id, null), [id]);
}
