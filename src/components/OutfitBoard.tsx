import { useRef } from 'react';
import type { Category, Item } from '../types';
import { boardLayout, wideLayout } from '../lib/board';
import { useSwipe } from '../lib/gestures';
import { price } from '../lib/money';
import { tint } from '../lib/tint';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';

interface Props {
  items: Item[];
  /** Tapping a piece: open it, or pick it to swap. */
  onPiece?: (item: Item) => void;
  /** Swiping one piece sideways: the next (1) or the one before (-1) takes its place. */
  onSwap?: (item: Item, step: 1 | -1) => void;
  /** Swiping the whole look: another outfit. */
  onNext?: (step: 1 | -1) => void;
  /** Tapping anywhere on the look, when the pieces aren't separate buttons. */
  onLook?: () => void;
  /** The category being changed right now. */
  active?: Category;
  locked?: (c: Category) => boolean;
  /** Pieces you don't own yet carry their price. */
  owned?: Set<string>;
  /** Landscape: pieces side by side. */
  wide?: boolean;
}

/** One outfit laid flat as a whole look, in a pool of its own colors. */
export function OutfitBoard({ items, onPiece, onSwap, onNext, onLook, active, locked, owned, wide }: Props) {
  const boxes = (wide ? wideLayout : boardLayout)(new Set(items.map((i) => i.category)));
  const root = useRef<HTMLElement>(null);
  const held = useRef<HTMLElement | null>(null);
  const swipes = !!(onSwap || onNext);

  const swipe = (step: 1 | -1) => {
    const it = items.find((i) => i.id === held.current?.dataset.id);
    if (onSwap && it) onSwap(it, step);
    else if (onNext) onNext(step);
  };
  useSwipe(root, {
    enabled: swipes,
    onLeft: () => swipe(1),
    onRight: () => swipe(-1),
    onDrag: (dx) => {
      const el = onSwap ? held.current : root.current;
      if (!el) return;
      el.style.translate = dx == null ? '' : `${dx * 0.6}px 0`;
      el.style.opacity = dx == null ? '' : String(Math.max(0.35, 1 - Math.abs(dx) / 260));
    },
  });

  const body = items.map((i) => {
    const b = boxes[i.category];
    if (!b) return null;
    const Piece = onPiece ? 'button' : 'div';
    return (
      <Piece
        key={i.id}
        data-id={i.id}
        className={`look-piece ${active === i.category ? 'on' : ''}`}
        style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%`, zIndex: b.z }}
        onClick={onPiece && (() => onPiece(i))}
        aria-label={onPiece ? i.name : undefined}
        aria-pressed={active ? active === i.category : undefined}
        title={i.name}
      >
        <ItemArt item={i} className="look-art" />
        {locked?.(i.category) && (
          <span className="look-lock">
            <Icon name="lock" size={12} />
          </span>
        )}
        {owned && !owned.has(i.id) && <span className="tag-buy">{i.price ? price(i) : 'Shop'}</span>}
      </Piece>
    );
  });
  const cls = `look ${wide ? 'wide' : ''} ${active ? 'picking' : ''}`;
  if (onLook)
    return (
      <button type="button" className={cls} style={tint(items)} onClick={onLook} aria-label={`Open outfit: ${items.map((i) => i.name).join(', ')}`}>
        {body}
      </button>
    );
  return (
    <div
      ref={root as React.RefObject<HTMLDivElement>}
      className={cls}
      style={tint(items)}
      {...(swipes ? { 'data-noswipe': '', onTouchStart: (e: React.TouchEvent) => (held.current = (e.target as Element).closest<HTMLElement>('.look-piece')) } : {})}
    >
      {body}
    </div>
  );
}
