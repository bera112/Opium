import { useEffect } from 'react';

/**
 * A selection pill that slides to whatever you pick, instead of jumping.
 * Works on any tab bar, segmented control or single-choice chip row: the
 * container gets CSS variables for the selected child's box, and a ::before
 * pseudo-element animates to it. No extra DOM, so React's tree is untouched.
 */
const CONTAINERS = '.tabs, .seg, .scroll-chips, .fit-pieces';
const ACTIVE = ':scope > .on:not([data-noglide]), :scope > [aria-current="page"]';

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
