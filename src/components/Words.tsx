import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { useSwipe } from '../lib/gestures';

export interface Word<T extends string> {
  id: T;
  label: string;
  /** Something new behind this word. */
  dot?: boolean;
}

/**
 * A row of plain words that is both the page's title and its navigation. A dot
 * slides under the one you're on (placed by lib/glide), and swiping the page
 * moves along the row.
 */
export function Words<T extends string>({ words, value, onChange, label, children }: { words: Word<T>[]; value: T | null; onChange: (id: T) => void; label: string; children?: ReactNode }) {
  return (
    <div className="words-bar">
      <div className="words scroll-chips" role="group" aria-label={label}>
        {words.map((w) => (
          <button key={w.id} className={`word ${w.id === value ? 'on' : ''}`} aria-pressed={w.id === value} onClick={() => (onChange(w.id), window.scrollTo({ top: 0 }))}>
            {w.label}
            {w.dot && w.id !== value && <i className="word-new" aria-label="New" />}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

/**
 * Swipe a page sideways to the next word. Past either end it hands over to `onEdge`,
 * which moves to the neighbouring tab. Put `data-noswipe` on the same element.
 */
export function usePages<T extends string>(ref: RefObject<HTMLElement>, ids: T[], value: T, onChange: (id: T) => void, onEdge?: (dir: 'left' | 'right') => void) {
  const [from, setFrom] = useState('');
  const flip = useRef(0);
  const go = (step: 1 | -1) => {
    const at = ids.indexOf(value);
    const next = ids[at + step];
    if (at < 0 || !next) return onEdge?.(step > 0 ? 'left' : 'right');
    flip.current ^= 1;
    setFrom(`enter-${step > 0 ? 'left' : 'right'}-${flip.current}`);
    onChange(next);
    window.scrollTo({ top: 0 });
  };
  useSwipe(ref, { onLeft: () => go(1), onRight: () => go(-1) });
  /** Class for the page body, so it arrives from the side it was pulled from. */
  return from;
}
