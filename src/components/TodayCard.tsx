import { useMemo, useState } from 'react';
import type { Item } from '../types';
import { dayKey, todaysOutfit } from '../lib/outfits';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';

interface Props {
  wardrobe: Item[];
  wornToday?: string;
  onWear: (ids: string[]) => void;
  onTryOn: (items: Item[]) => void;
  onOpen: (item: Item) => void;
}

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'long' });

export function TodayCard({ wardrobe, wornToday, onWear, onTryOn, onOpen }: Props) {
  const [offset, setOffset] = useState(0);
  const outfit = useMemo(() => todaysOutfit(wardrobe, offset), [wardrobe, offset]);
  if (!outfit) return null;
  const logged = wornToday === dayKey();
  const fresh = outfit.items.filter((i) => !i.lastWorn || Date.now() - i.lastWorn > 14 * 24 * 3600 * 1000).length;

  return (
    <section className="today">
      <div className="today-text">
        <h2>What to wear {WEEKDAY.format(new Date())}</h2>
        <p>
          {outfit.reasons.slice(0, 2).join('. ')}.
          {fresh >= outfit.items.length - 1 && wardrobe.some((i) => i.worn) ? ' Mostly pieces you haven’t worn in a while.' : ''}
        </p>
        <div className="actions">
          <button className="btn primary" disabled={logged} onClick={() => onWear(outfit.items.map((i) => i.id))}>
            {logged ? (
              <>
                <Icon name="check" size={16} /> Logged for today
              </>
            ) : (
              'Wearing it today'
            )}
          </button>
          <button className="btn ghost" onClick={() => onTryOn(outfit.items)}>
            Try on
          </button>
          <button className="btn ghost" onClick={() => setOffset(offset + 1)} aria-label="Show another outfit">
            <Icon name="shuffle" size={16} /> <span className="hide-sm">Another</span>
          </button>
        </div>
      </div>
      <div className="today-pieces">
        {outfit.items.map((i) => (
          <button key={i.id} className="today-piece" onClick={() => onOpen(i)} title={i.name}>
            <ItemArt item={i} />
            <span>{i.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
