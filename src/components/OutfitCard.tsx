import { total } from '../lib/money';
import type { ReactNode } from 'react';
import type { Item } from '../types';
import { OutfitBoard } from './OutfitBoard';
import { scoreLabel } from '../lib/outfits';
import { Icon } from './Icon';

interface Props {
  items: Item[];
  score: number;
  reasons: string[];
  owned: Set<string>;
  onItemClick?: (item: Item) => void;
  footer?: ReactNode;
  onShare?: () => void;
}

export function OutfitCard({ items, score, reasons, owned, onItemClick, footer, onShare }: Props) {
  const toBuy = items.filter((i) => !owned.has(i.id));
  const cost = total(toBuy);
  const pct = Math.round(score * 100);
  return (
    <article className="outfit">
      <OutfitBoard items={items} owned={owned} onPiece={onItemClick} />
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
