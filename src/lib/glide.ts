import { useEffect } from 'react';

/**
 * A selection pill that slides to whatever you pick, instead of jumping.
 * Works on any tab bar, segmented control or single-choice chip row: the
 * container gets CSS variables for the selected child's box, and a ::before
 * pseudo-element animates to it. No extra DOM, so React's tree is untouched.
 */
const CONTAINERS = '.tabs, .seg, .scroll-chips, .fit-pieces';
const ACTIVE = ':scope > .on:not([data-noglide]), :scope > [aria-current="page"]';

/**
 * The tab bar's pill moves like Apple's: it stretches toward the tab you tapped, squeezes a
 * little as it crosses the bar, and settles with a soft bounce. Only transforms are animated,
 * so it stays smooth while the next screen is being drawn.
 */
function slide(c: HTMLElement, x: number, y: number, w: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !c.animate) return;
  // Start from where the pill is right now, even mid-slide.
  const now = new DOMMatrixReadOnly(getComputedStyle(c, '::before').transform);
  const from = now.e;
  const d = x - from;
  if (Math.abs(d) < 2) return;
  const far = Math.min(1, Math.abs(d) / (w * 3));
  const at = (p: number, sx: number, sy: number) => `translate(${from + d * p}px, ${y}px) scale(${sx}, ${sy})`;
  c.getAnimations({ subtree: true }).forEach((a) => a.id === 'pill' && a.cancel());
  c.animate(
    [
      { transform: at(0, now.a, now.d), easing: 'cubic-bezier(0.4, 0, 0.7, 1)' },
      { transform: at(0.5, 1.2 + far * 0.25, 0.9), offset: 0.3, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
      { transform: at(1.03, 0.97, 1.04), offset: 0.68, easing: 'ease-in-out' },
      { transform: at(1, 1, 1) },
    ],
    { id: 'pill', duration: 460 + far * 120, pseudoElement: '::before' },
  );
}

function place(c: HTMLElement) {
  const on = Array.from(c.querySelectorAll<HTMLElement>(ACTIVE));
  c.classList.add('glides');
  if (on.length !== 1) {
    c.style.setProperty('--go', '0');
    return;
  }
  const a = on[0];
  const prev = c.dataset.glideAt;
  const at = `${a.offsetLeft},${a.offsetTop},${a.offsetWidth},${a.offsetHeight}`;
  if (prev === at && c.style.getPropertyValue('--go') === '1') return;
  c.dataset.glideAt = at;
  if (c.matches('.tabs') && prev) slide(c, a.offsetLeft, a.offsetTop, a.offsetWidth);
  c.style.setProperty('--gx', `${a.offsetLeft}px`);
  c.style.setProperty('--gy', `${a.offsetTop}px`);
  c.style.setProperty('--gw', `${a.offsetWidth}px`);
  c.style.setProperty('--gh', `${a.offsetHeight}px`);
  c.style.setProperty('--go', '1');
  // Keep the picked chip in view in scrolling rows.
  if (prev && c.scrollWidth > c.clientWidth + 2) {
    const left = a.offsetLeft - (c.clientWidth - a.offsetWidth) / 2;
    c.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  // First placement snaps; later ones glide.
  if (!c.classList.contains('glide-ready')) requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add('glide-ready')));
}

export function useGlide() {
  useEffect(() => {
    let frame = 0;
    const sized = new WeakSet<Element>();
    const ro = new ResizeObserver(() => schedule());
    const all = () => {
      frame = 0;
      document.querySelectorAll<HTMLElement>(CONTAINERS).forEach((c) => {
        if (!sized.has(c)) {
          sized.add(c);
          ro.observe(c);
        }
        place(c);
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(all);
    };
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-current'] });
    window.addEventListener('resize', schedule);
    void document.fonts?.ready.then(schedule);
    schedule();
    return () => {
      mo.disconnect();
      ro.disconnect();
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
}
