import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSwipe } from '../lib/gestures';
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

export function Modal({ onClose, children, wide }: { onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(0);
  // Swipe right anywhere on the sheet to go back, like a pushed screen on iPhone.
  useSwipe(box, { onRight: onClose, onDrag: (dx) => setDrag(dx && dx > 0 ? dx : 0) });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // Focus the dialog itself: screen readers announce it, and no button shows a focus ring on open.
    nameByHeading(box.current);
    box.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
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
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        className={`modal ${wide ? 'wide' : ''} ${drag ? 'dragging' : ''}`}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        style={drag ? { transform: `translateX(${drag}px)`, opacity: Math.max(0.4, 1 - drag / 600) } : undefined}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <Icon name="close" size={18} />
        </button>
        {children}
      </div>
    </div>
  );
}
