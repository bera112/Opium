import { price, total } from '../lib/money';
import type { CSSProperties, ReactNode } from 'react';
import type { Category, Item } from '../types';
import { ItemArt } from './GarmentArt';
import { scoreLabel } from '../lib/outfits';
import { Icon } from './Icon';

const AREA: Record<Category, string> = {
  outerwear: 'outer',
  top: 'top',
  dress: 'top',
  bottom: 'bottom',
  shoes: 'shoes',
  accessory: 'acc',
};

interface Props {
  items: Item[];
  score: number;
  reasons: string[];
  owned: Set<string>;
  onItemClick?: (item: Item) => void;
  footer?: ReactNode;
  highlightId?: string;
  onShare?: () => void;
}

/** A soft wash of the outfit's own colors behind its pieces, most colorful first. */
export function tint(items: Item[]): CSSProperties {
  const sat = (hex: string) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return Math.max(r, g, b) - Math.min(r, g, b);
  };
  const cs = items.map((i) => i.color).filter((c) => /^#[0-9a-f]{6}/i.test(c)).sort((a, b) => sat(b) - sat(a));
  return { '--c1': cs[0] ?? '#888888', '--c2': cs[1] ?? cs[0] ?? '#888888' } as CSSProperties;
}

export function OutfitCard({ items, score, reasons, owned, onItemClick, footer, highlightId, onShare }: Props) {
  const toBuy = items.filter((i) => !owned.has(i.id));
  const cost = total(toBuy);
  const has = (c: Category) => items.some((i) => i.category === c);
  const layout = [has('dress') ? 'dress' : 'sep', has('outerwear') ? 'outer' : 'noouter', has('accessory') ? 'acc' : 'noacc'].join('-');
  const pct = Math.round(score * 100);
  return (
    <article className="outfit">
      <div className={`flatlay l-${layout}`} style={tint(items)}>
        {items.map((item) => (
          <button
            key={item.id}
            className={`piece area-${AREA[item.category]} ${item.id === highlightId ? 'highlight' : ''}`}
            onClick={() => onItemClick?.(item)}
            title={item.name}
            aria-label={item.name}
          >
            <ItemArt item={item} />
            {!owned.has(item.id) && <span className="tag-buy">{item.price ? price(item) : 'Shop'}</span>}
          </button>
        ))}
      </div>
      <div className="outfit-meta">
        <div className="score-row">
          <span className="palette" role="img" aria-label={`${scoreLabel(score)} match, ${pct} out of 100. ${reasons.slice(0, 2).join('. ')}`}>
            {items.map((i) => (
              <i key={i.id} style={{ background: i.color }} />
            ))}
          </span>
          <span className="outfit-label">
            {scoreLabel(score)} match
            {toBuy.length > 0 && <span className="buy-note"> · {toBuy.length} to buy{cost ? `, ${cost}` : ''}</span>}
          </span>
          {onShare && (
            <button className="share-btn" onClick={onShare} aria-label="Save as image" title="Save as image">
              <Icon name="share" size={16} />
            </button>
          )}
        </div>
        {footer}
      </div>
    </article>
  );
}
