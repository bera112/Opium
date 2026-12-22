import { useEffect } from 'react';
import { gsap, reducedMotion, ripple } from './motion';

/**
 * Small moments borrowed from the best apps (catalogued on 60fps.design):
 *  - Like: a heart that fills springs up and throws a few petals (Threads, Instagram).
 *  - Unlike: it dips and settles, so taking it back also feels answered.
 * Works for every heart icon in the app without touching each button: it reacts
 * when a heart the person just tapped flips to filled.
 */
let lastTap: { el: Element; at: number } | null = null;

/** The card a detail sheet was opened from, so the sheet can grow out of it. */
let origin: { el: HTMLElement; at: number } | null = null;
export function takeOrigin(): HTMLElement | null {
  const o = origin;
  origin = null;
  return o && Date.now() - o.at < 800 && o.el.isConnected ? o.el : null;
}

export function like(btn: Element, svg: SVGElement) {
  if (reducedMotion()) return;
  gsap.fromTo(svg, { scale: 0.4 }, { scale: 1, duration: 0.55, ease: 'back.out(4)', clearProps: 'transform', transformOrigin: '50% 55%' });
  const r = btn.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const color = getComputedStyle(btn).color || '#b6f23a';
  const layer = document.createElement('div');
  layer.className = 'burst';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const ring = document.createElement('b');
  ring.className = 'like-ring';
  ring.style.cssText = `left:${x}px;top:${y}px;border-color:${color}`;
  layer.appendChild(ring);
  const tl = gsap.timeline({ onComplete: () => layer.remove() });
  tl.fromTo(ring, { scale: 0.3, opacity: 0.9 }, { scale: 1.6, opacity: 0, duration: 0.5, ease: 'power2.out' }, 0);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'petal';
    p.style.cssText = `left:${x}px;top:${y}px;background:${color}`;
    layer.appendChild(p);
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const d = 22 + (i % 2) * 6;
    tl.fromTo(
      p,
      { x: 0, y: 0, scale: 0.4, opacity: 1 },
      { x: Math.cos(a) * d, y: Math.sin(a) * d, scale: 1, duration: 0.42, ease: 'power3.out' },
      0.04,
    ).to(p, { scale: 0, opacity: 0, duration: 0.25, ease: 'power1.in' }, 0.32);
  }
}

function unlike(svg: SVGElement) {
  if (reducedMotion()) return;
  gsap.fromTo(svg, { scale: 0.75 }, { scale: 1, duration: 0.35, ease: 'back.out(2.5)', clearProps: 'transform' });
}

export function useMicro() {
  useEffect(() => {
    const down = (e: Event) => {
      const t = e.target as Element | null;
      const btn = t?.closest?.('button, [role="button"], a');
      if (btn) lastTap = { el: btn, at: Date.now() };
      const card = t?.closest?.('.card-hit, .item-card, main .look-piece');
      if (card) origin = { el: (card.closest('[data-flip-id]') as HTMLElement) ?? (card as HTMLElement), at: Date.now() };
    };
    // Changing tabs sends out the same rings the app opens with.
    const click = (e: Event) => {
      const tab = (e.target as Element | null)?.closest?.('.navbar .tab, .navbar .add-dot');
      if (tab) ripple(tab.querySelector('.tab-icon') ?? tab);
    };
    document.addEventListener('click', click, true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', down, true);

    const mo = new MutationObserver((list) => {
      for (const m of list) {
        const svg = m.target as SVGElement;
        if (m.attributeName !== 'fill' || svg.getAttribute('data-icon') !== 'heart') continue;
        const tap = lastTap;
        if (!tap || Date.now() - tap.at > 1500 || !tap.el.contains(svg)) continue;
        if (svg.getAttribute('fill') === 'currentColor') like(tap.el, svg);
        else unlike(svg);
      }
    });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['fill'], attributeOldValue: false });
    return () => {
      document.removeEventListener('click', click, true);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', down, true);
      mo.disconnect();
    };
  }, []);
}
