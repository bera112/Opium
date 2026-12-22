import { total } from '../lib/money';
import type { ReactNode } from 'react';
import type { Item } from '../types';
import { OutfitBoard } from './OutfitBoard';
import { scoreLabel } from '../lib/outfits';
import { Icon } from './Icon';

interface Props {
  items: Item[];
  score: number;
  owned: Set<string>;
  /** Tapping the look opens it to style. */
  onLook: () => void;
  /** Its name, or what it's for. Without one the card says how well it matches. */
  title?: ReactNode;
  saved?: boolean;
  onSave?: () => void;
  children?: ReactNode;
}

/** One look and one line under it. Tapping the look opens it; everything else lives there. */
export function OutfitCard({ items, score, owned, onLook, title, saved, onSave, children }: Props) {
  const toBuy = items.filter((i) => !owned.has(i.id));
  const cost = total(toBuy);
  return (
    <article className="outfit">
      <OutfitBoard items={items} owned={owned} onLook={onLook} />
      <div className="outfit-line">
        {title ?? <span>{toBuy.length ? `${cost ?? toBuy.length} to buy` : `${scoreLabel(score)} match`}</span>}
        {onSave && (
          <button className={`icon-btn save-look ${saved ? 'on' : ''}`} disabled={saved} aria-label={saved ? 'Saved' : 'Save outfit'} title={saved ? 'Saved' : 'Save'} onClick={onSave}>
            <Icon name="heart" size={19} filled={saved} />
          </button>
        )}
        {children}
      </div>
    </article>
  );
}
