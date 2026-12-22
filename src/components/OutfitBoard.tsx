import type { Category, Item } from '../types';
import { boardLayout, wideLayout } from '../lib/board';
import { price } from '../lib/money';
import { tint } from '../lib/tint';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';

interface Props {
  items: Item[];
  /** Tapping a piece: open it, or pick it to swap. */
  onPiece?: (item: Item) => void;
  /** The category being changed right now. */
  active?: Category;
  locked?: (c: Category) => boolean;
  /** Pieces you don't own yet carry their price. */
  owned?: Set<string>;
  /** Landscape: pieces side by side. */
  wide?: boolean;
}

/** One outfit laid flat as a whole look, on a wash of its own colors. */
export function OutfitBoard({ items, onPiece, active, locked, owned, wide }: Props) {
  const boxes = (wide ? wideLayout : boardLayout)(new Set(items.map((i) => i.category)));
  return (
    <div className={`look ${wide ? 'wide' : ''}`} style={tint(items)}>
      {items.map((i) => {
        const b = boxes[i.category];
        if (!b) return null;
        const Piece = onPiece ? 'button' : 'div';
        return (
          <Piece
            key={i.id}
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
      })}
    </div>
  );
}
