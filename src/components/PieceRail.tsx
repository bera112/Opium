import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Item } from '../types';
import { reducedMotion } from '../lib/motion';
import { tap } from '../lib/native';
import { ItemArt } from './GarmentArt';

interface Props {
  options: (Item | null)[];
  value: string | null;
  onPick: (id: string | null) => void;
  noneLabel: string;
}

/**
 * Pieces in a row with the one you're wearing in the middle. Swipe and whatever
 * settles in the centre is what you wear; tapping or the arrow keys do the same.
 */
export function PieceRail({ options, value, onPick, noneLabel }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  /** Where we last scrolled to ourselves, so our own scrolling isn't read as a choice. */
  const mine = useRef(true);

  const at = () => options.findIndex((o) => (o?.id ?? null) === value);
  const centre = (n: number, smooth: boolean) => {
    const el = rail.current;
    const card = el?.children[n] as HTMLElement | undefined;
    if (!el || !card) return;
    const left = card.offsetLeft - (el.clientWidth - card.clientWidth) / 2;
    if (Math.abs(el.scrollLeft - left) < 3) return;
    mine.current = true;
    el.scrollTo({ left, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  };
  useLayoutEffect(() => centre(at(), false), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => centre(at(), true), [value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const settle = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const el = rail.current;
      if (!el || mine.current) return void (mine.current = false);
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = 0;
      let gap = Infinity;
      Array.from(el.children).forEach((c, n) => {
        const d = Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).clientWidth / 2 - mid);
        if (d < gap) [gap, best] = [d, n];
      });
      const id = options[best]?.id ?? null;
      if (id !== value) {
        void tap();
        onPick(id);
      }
    }, 110);
  };

  return (
    <div
      className="rail"
      ref={rail}
      data-noswipe
      role="group"
      aria-label="Choose a piece"
      onScroll={settle}
      onPointerDown={() => (mine.current = false)}
      onWheel={() => (mine.current = false)}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const next = at() + step;
        if (!step || next < 0 || next >= options.length) return;
        e.preventDefault();
        onPick(options[next]?.id ?? null);
        (rail.current?.children[next] as HTMLElement | undefined)?.focus({ preventScroll: true });
      }}
    >
      {options.map((o) => {
        const on = (o?.id ?? null) === value;
        return (
          <button
            key={o?.id ?? 'none'}
            className={`rail-card ${on ? 'on' : ''}`}
            aria-label={o ? o.name : noneLabel}
            aria-pressed={on}
            onClick={() => {
              if (on) return;
              void tap();
              onPick(o?.id ?? null);
            }}
          >
            {o ? <ItemArt item={o} /> : <span className="rail-none">None</span>}
          </button>
        );
      })}
    </div>
  );
}
