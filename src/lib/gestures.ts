import { useEffect, useRef, type RefObject } from 'react';

/**
 * Touch gestures, written on Pointer events so they work with a finger, a pen and
 * (for testing) synthetic touches. Each one has a tap or key equivalent elsewhere:
 * gestures only make things faster, they never hide anything.
 */

const EDGE = 22; // leave the screen edges to the system's own back gesture
const MIN = 64; // px a swipe must travel
const SLOP = 10; // px of wobble before we decide which way the finger is going

/** True when a touch on `el` belongs to something that scrolls sideways or is dragged. */
export function ownsHorizontal(el: Element | null, stop?: Element | null): boolean {
  for (let n = el; n && n !== stop && n !== document.body; n = n.parentElement) {
    if (n instanceof HTMLElement) {
      if (n.dataset.noswipe !== undefined) return true;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName) || n.isContentEditable) return true;
      const ox = getComputedStyle(n).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true;
    }
  }
  return false;
}

export interface SwipeHandlers {
  onLeft?: () => void;
  onRight?: () => void;
  /** Follow the finger: dx while dragging sideways, null when released. */
  onDrag?: (dx: number | null) => void;
  enabled?: boolean;
}

/**
 * Horizontal swipes on `ref`, ignoring vertical scrolls, sideways scrollers and screen
 * edges. Uses touch events: pointer events get cancelled as soon as the browser
 * starts panning, touch events keep coming.
 */
export function useSwipe(ref: RefObject<HTMLElement | null>, h: SwipeHandlers) {
  const latest = useRef(h);
  latest.current = h;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { x: number; y: number; t: number } | null = null;
    let mode: 'undecided' | 'x' | 'y' = 'undecided';
    let dx = 0;

    const down = (e: TouchEvent) => {
      start = null;
      if (latest.current.enabled === false || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
      if (ownsHorizontal(e.target as Element, el)) return;
      start = { x: t.clientX, y: t.clientY, t: performance.now() };
      mode = 'undecided';
      dx = 0;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) return cancel();
      const t = e.touches[0];
      dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (mode === 'undecided' && Math.hypot(dx, dy) > SLOP) mode = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'x' : 'y';
      if (mode === 'x') latest.current.onDrag?.(dx);
    };
    const up = () => {
      if (!start) return;
      const fast = Math.abs(dx) / Math.max(1, performance.now() - start.t) > 0.5;
      const went = mode === 'x' && (Math.abs(dx) > MIN || (fast && Math.abs(dx) > 30));
      latest.current.onDrag?.(null);
      start = null;
      if (!went) return;
      if (dx < 0) latest.current.onLeft?.();
      else latest.current.onRight?.();
    };
    const cancel = () => {
      if (start) latest.current.onDrag?.(null);
      start = null;
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', up);
    el.addEventListener('touchcancel', cancel);
    return () => {
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', up);
      el.removeEventListener('touchcancel', cancel);
    };
  }, [ref]);
}

/**
 * Press and hold. `bind(onHold)` returns props for an element; one press is tracked
 * at a time, in a ref, so a re-render mid-press doesn't lose it. The click that
 * follows a hold is swallowed, so holding a tab opens its shortcuts without also
 * switching to it. Right-click and the menu key do the same on a computer.
 */
export function useLongPress(ms = 450) {
  const st = useRef({ timer: 0, held: false, x: 0, y: 0, on: false });
  const clear = () => {
    window.clearTimeout(st.current.timer);
    st.current.on = false;
  };
  useEffect(() => clear, []);
  return (onHold: (el: HTMLElement) => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const s = st.current;
      s.held = false;
      if (e.pointerType === 'mouse') return;
      const el = e.currentTarget;
      clear();
      Object.assign(s, { x: e.clientX, y: e.clientY, on: true });
      s.timer = window.setTimeout(() => {
        s.held = true;
        s.on = false;
        navigator.vibrate?.(8);
        onHold(el);
      }, ms);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = st.current;
      if (s.on && Math.hypot(e.clientX - s.x, e.clientY - s.y) > SLOP) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onClickCapture: (e: React.MouseEvent) => {
      if (st.current.held) {
        e.preventDefault();
        e.stopPropagation();
        st.current.held = false;
      }
    },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      e.preventDefault();
      clear();
      onHold(e.currentTarget);
    },
  });
}
