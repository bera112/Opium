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

export function OutfitCard({ items, score, reasons, owned, onItemClick, footer, highlightId, onShare }: Props) {
  const toBuy = items.filter((i) => !owned.has(i.id));
  const cost = total(toBuy);
  const has = (c: Category) => items.some((i) => i.category === c);
  const layout = [has('dress') ? 'dress' : 'sep', has('outerwear') ? 'outer' : 'noouter', has('accessory') ? 'acc' : 'noacc'].join('-');
  const pct = Math.round(score * 100);
  return (
    <article className="outfit">
      <div className={`flatlay l-${layout}`}>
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
          <span className="score" style={{ '--p': `${pct}%` } as CSSProperties} role="img" aria-label={`Match score ${pct} out of 100`}>
            {pct}
          </span>
          <strong>{scoreLabel(score)} match</strong>
          {onShare && (
            <button className="share-btn" onClick={onShare} aria-label="Save as image" title="Save as image">
              <Icon name="share" size={16} />
            </button>
          )}
          {toBuy.length > 0 && (
            <span className="buy-note">
              {toBuy.length} to buy{cost ? ` · ${cost}` : ''}
            </span>
          )}
        </div>
        <ul className="reasons">
          {reasons.slice(0, 3).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="piece-names">{items.map((i) => i.name).join(' · ')}</p>
        {footer}
      </div>
    </article>
  );
}
