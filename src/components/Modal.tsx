import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useSwipe } from '../lib/gestures';
import { takeOrigin } from '../lib/micro';
import { gsap, reducedMotion } from '../lib/motion';
import { Icon } from './Icon';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Keep Tab and Shift+Tab inside `root`. Returns true when it moved focus. */
export function trapTab(e: KeyboardEvent, root: HTMLElement | null): boolean {
  if (e.key !== 'Tab' || !root) return false;
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
  if (!items.length) return false;
  const [head, tail] = [items[0], items[items.length - 1]];
  const inside = root.contains(document.activeElement);
  if (!inside || (e.shiftKey && (document.activeElement === head || document.activeElement === root))) {
    e.preventDefault();
    (e.shiftKey ? tail : head).focus();
    return true;
  }
  if (!e.shiftKey && document.activeElement === tail) {
    e.preventDefault();
    head.focus();
    return true;
  }
  return false;
}

let ids = 0;
/** Name a dialog by its first heading, so screen readers say "Settings, dialog" and not just "dialog". */
export function nameByHeading(root: HTMLElement | null) {
  const h = root?.querySelector<HTMLElement>('h1, h2, h3');
  if (!root || !h) return;
  if (!h.id) h.id = `dlg-title-${++ids}`;
  root.setAttribute('aria-labelledby', h.id);
}

export function Modal({ onClose, children, wide, onto }: { onClose: () => void; children: ReactNode; wide?: boolean; /** Closing lands on another full screen, not on the page beneath. */ onto?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const from = useRef<HTMLElement | null>(null);
  const leaving = useRef(false);
  const [drag, setDrag] = useState(0);
  const [morph, setMorph] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const ontoRef = useRef(onto);
  ontoRef.current = onto;

  const flyer = useRef<HTMLElement | null>(null);

  /** The card's picture and the sheet's picture: the shared element. */
  const arts = () => {
    const card = from.current?.querySelector<HTMLElement>('.art');
    const big = box.current?.querySelector<HTMLElement>('.art');
    return card && big && card.isConnected ? { card, big } : null;
  };

  /** A copy of the picture that flies between two boxes above everything else. */
  const fly = (src: HTMLElement, a: DOMRect, z: DOMRect, back: boolean) => {
    flyer.current?.remove();
    const f = src.cloneNode(true) as HTMLElement;
    f.classList.add('flyer');
    f.setAttribute('aria-hidden', 'true');
    // Laid out at the size its own page gives it and scaled from there, so the hook keeps its proportions both ways.
    const at = back ? a : z;
    Object.assign(f.style, { visibility: 'visible', left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` });
    document.body.appendChild(f);
    flyer.current = f;
    const s = a.width / z.width;
    if (back) return gsap.fromTo(f, { x: 0, y: 0, scale: 1 }, { x: z.left - a.left, y: z.top - a.top, scale: 1 / s, duration: 0.38, ease: 'power3.inOut' });
    return gsap.fromTo(
      f,
      { x: a.left - z.left, y: a.top - z.top, scale: s, borderRadius: 12 / s },
      { x: 0, y: 0, scale: 1, borderRadius: 22, duration: 0.52, ease: 'expo.out' },
    );
  };
  const visible = (r: DOMRect) => r.width > 0 && r.bottom > 0 && r.top < innerHeight;

  // Shared element: a sheet opened from a card lifts that card's picture and
  // flies it into place (Peaks, App Store), and on close flies it back home.
  useLayoutEffect(() => {
    const el = takeOrigin();
    const b = box.current;
    if (!el || !b || reducedMotion()) return;
    from.current = el;
    const pair = arts();
    if (!pair) return;
    b.classList.add('morph');
    setMorph(true);
    const a = pair.card.getBoundingClientRect();
    const z = pair.big.getBoundingClientRect();
    if (!visible(a)) return;
    pair.card.style.visibility = 'hidden';
    pair.big.style.visibility = 'hidden';
    const tl = gsap.timeline({
      onComplete: () => {
        pair.big.style.visibility = '';
        flyer.current?.remove();
        flyer.current = null;
      },
    });
    tl.add(fly(pair.card, a, z, false), 0);
    tl.from(b, { opacity: 0, y: 28, duration: 0.42, ease: 'power3.out', clearProps: 'opacity,transform' }, 0.02);
    if (back.current) tl.from(back.current, { backgroundColor: 'rgba(0,0,0,0)', duration: 0.35, clearProps: 'backgroundColor' }, 0);
    return () => {
      tl.progress(1).kill();
      pair.card.style.visibility = '';
      flyer.current?.remove();
    };
  }, []);

  const dismiss = useCallback((swiped = 0) => {
    if (leaving.current) return;
    const pair = reducedMotion() ? null : arts();
    const b = box.current;
    if (!b || reducedMotion()) return closeRef.current();
    // The page underneath comes back while this one goes, so there is never an empty moment in between.
    const away = (x: number) => {
      leaving.current = true;
      if (!ontoRef.current) back.current?.classList.add('leaving');
      b.style.animation = 'none';
      if (pair) pair.card.style.visibility = '';
      gsap.fromTo(b, { x }, { x: x ? innerWidth : 0, y: x ? 0 : 16, duration: 0.22, ease: 'power2.in', onComplete: () => closeRef.current() });
      gsap.to(b, { opacity: 0, duration: 0.18, ease: 'power1.out' });
    };
    if (swiped || !pair) return away(swiped);
    const a = pair.big.getBoundingClientRect();
    const z = pair.card.getBoundingClientRect();
    if (!visible(a) || !visible(z)) return away(0);
    leaving.current = true;
    back.current?.classList.add('leaving');
    pair.big.style.visibility = 'hidden';
    const tl = gsap.timeline({
      onComplete: () => {
        pair.card.style.visibility = '';
        closeRef.current();
        requestAnimationFrame(() => {
          flyer.current?.remove();
          flyer.current = null;
        });
      },
    });
    tl.add(fly(pair.big, a, z, true), 0);
    tl.to(b, { opacity: 0, duration: 0.18, ease: 'power1.out' }, 0);
    if (back.current) tl.to(back.current, { backgroundColor: 'rgba(0,0,0,0)', duration: 0.3 }, 0.04);
  }, []);

  // Swipe right anywhere on the sheet to go back, like a pushed screen on iPhone.
  const far = useRef(0);
  useSwipe(box, {
    onRight: () => dismiss(far.current),
    onDrag: (dx) => {
      if (dx) far.current = Math.max(0, dx);
      setDrag(dx && dx > 0 ? dx : 0);
    },
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // Focus the dialog itself: screen readers announce it, and no button shows a focus ring on open.
    nameByHeading(box.current);
    box.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return dismiss();
      trapTab(e, box.current);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      // Opened without a button (the welcome screen): land on the page title, not on <body>.
      const back = opener && opener !== document.body && opener.isConnected ? opener : document.querySelector<HTMLElement>('main h1, h1');
      if (back && !back.matches(FOCUSABLE) && !back.hasAttribute('tabindex')) back.setAttribute('tabindex', '-1');
      back?.focus?.({ preventScroll: true });
    };
  }, [onClose, dismiss]);

  return (
    <div ref={back} className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && dismiss()}>
      <div
        ref={box}
        className={`modal ${wide ? 'wide' : ''} ${drag ? 'dragging' : ''} ${morph ? 'morph' : ''}`}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        style={drag ? { transform: `translateX(${drag}px)`, opacity: Math.max(0.4, 1 - drag / 600) } : undefined}
      >
        <button className="modal-close" onClick={() => dismiss()} aria-label="Close">
          <Icon name="close" size={18} />
        </button>
        {children}
      </div>
    </div>
  );
}
