import { useLayoutEffect, useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(Flip, useGSAP);

export { gsap, useGSAP };

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** iOS-like curves, shared by every GSAP animation in the app. */
export const EASE = { move: 'power3.out', enter: 'power2.out' };

/**
 * Cards glide to their new place when a filter, search or sort changes a grid,
 * instead of jumping. Positions are captured on the tap or keystroke that
 * causes the change (FLIP: first, last, invert, play), so no handler needs
 * to know about it. New cards fade and grow in. The first render staggers in.
 */
export function useFlipGrid(ref: RefObject<HTMLElement>, layoutKey: string) {
  const state = useRef<{ s: Flip.FlipState; at: number } | null>(null);
  const first = useRef(true);

  useLayoutEffect(() => {
    const grab = () => {
      const el = ref.current;
      if (!el || reducedMotion()) return;
      state.current = { s: Flip.getState(el.querySelectorAll('[data-flip-id]')), at: Date.now() };
    };
    document.addEventListener('pointerdown', grab, true);
    document.addEventListener('keydown', grab, true);
    return () => {
      document.removeEventListener('pointerdown', grab, true);
      document.removeEventListener('keydown', grab, true);
    };
  }, [ref]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    const cards = el.querySelectorAll<HTMLElement>('[data-flip-id]');
    if (first.current) {
      first.current = false;
      const tw = gsap.from(Array.from(cards).slice(0, 15), { opacity: 0, scale: 0.3, y: 30, duration: 0.65, ease: 'back.out(1.5)', stagger: 0.035, clearProps: 'opacity,transform' });
      return () => void tw.progress(1).kill();
    }
    const saved = state.current;
    state.current = null;
    if (!saved || Date.now() - saved.at > 2000) return;
    const tl = Flip.from(saved.s, {
      targets: cards,
      duration: 0.5,
      ease: EASE.move,
      scale: false,
      simple: true,
      prune: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.5)', stagger: 0.03, clearProps: 'opacity,transform' }),
    });
    return () => void tl.progress(1).kill();
  }, [ref, layoutKey]);
}

/**
 * The app's one big moment: when you save an outfit, a small burst of light
 * scatters from the button that saved it. Kept rare on purpose.
 */
export function celebrate(from?: Element | null) {
  if (reducedMotion() || typeof document === 'undefined') return;
  const r = from instanceof HTMLElement ? from.getBoundingClientRect() : null;
  const x = r ? r.left + r.width / 2 : innerWidth / 2;
  const y = r ? r.top + r.height / 2 : innerHeight / 2;
  const layer = document.createElement('div');
  layer.className = 'burst';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const colors = ['#b6f23a', '#8fd12c', '#ffffff', '#e6ffd0'];
  const bits = Array.from({ length: 18 }, (_, i) => {
    const b = document.createElement('i');
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
    b.style.background = colors[i % colors.length];
    if (i % 3 === 0) b.style.borderRadius = '2px';
    layer.appendChild(b);
    return b;
  });
  const tl = gsap.timeline({ onComplete: () => layer.remove() });
  bits.forEach((b, i) => {
    const a = (i / bits.length) * Math.PI * 2 + gsap.utils.random(-0.2, 0.2);
    const d = gsap.utils.random(46, 96);
    tl.fromTo(
      b,
      { x: 0, y: 0, scale: gsap.utils.random(0.6, 1.2), opacity: 1 },
      { x: Math.cos(a) * d, y: Math.sin(a) * d + 30, rotation: gsap.utils.random(-120, 120), opacity: 0, duration: gsap.utils.random(0.7, 1), ease: 'power3.out' },
      0,
    );
  });
  if (from instanceof HTMLElement) tl.fromTo(from, { scale: 0.92 }, { scale: 1, duration: 0.5, ease: 'back.out(3)', clearProps: 'transform' }, 0);
}

let launched = false;
const waiting = new Set<() => void>();
/** The opening scene has finished: whatever waited underneath can make its entrance. */
export function markLaunched() {
  launched = true;
  waiting.forEach((f) => f());
  waiting.clear();
}
export function whenLaunched(f: () => void): () => void {
  if (launched) return f(), () => undefined;
  waiting.add(f);
  return () => void waiting.delete(f);
}

/** The opening's entrance: out of the dark, small and blurred, into place with a little spring. */
export const BLOOM = { from: { scale: 0.3, opacity: 0, filter: 'blur(12px)' }, to: { scale: 1, opacity: 1, filter: 'blur(0px)', duration: 0.7, ease: 'back.out(1.5)', clearProps: 'transform,opacity,filter' } };

/** Rings of light leaving a point on the screen, as when the app opens. */
export function ripple(from: Element, size = 90) {
  if (reducedMotion()) return;
  const r = from.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'burst';
  layer.setAttribute('aria-hidden', 'true');
  const rings = [0, 1].map(() => {
    const b = document.createElement('b');
    b.className = 'light-ring';
    b.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;width:${size}px;height:${size}px;margin:${-size / 2}px`;
    layer.appendChild(b);
    return b;
  });
  document.body.appendChild(layer);
  gsap.fromTo(rings, { scale: 0.35, opacity: 0.7 }, { scale: 2.4, opacity: 0, duration: 0.95, stagger: 0.14, ease: 'power2.out', onComplete: () => layer.remove() });
}
