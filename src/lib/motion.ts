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
      const tw = gsap.from(Array.from(cards).slice(0, 12), { opacity: 0, y: 14, duration: 0.45, ease: EASE.enter, stagger: 0.03, clearProps: 'opacity,transform' });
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
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.35, ease: EASE.enter, stagger: 0.02, clearProps: 'opacity,transform' }),
    });
    return () => void tl.progress(1).kill();
  }, [ref, layoutKey]);
}
