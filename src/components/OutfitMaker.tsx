import { useMemo, useState } from 'react';
import type { Category, Item, Style } from '../types';
import { scoreOutfit, sortBySlot, outfitKey } from '../lib/outfits';
import { shareOutfit } from '../lib/share';
import { ItemArt } from './GarmentArt';
import { OutfitCard } from './OutfitCard';
import { Icon } from './Icon';

interface Props {
  wardrobe: Item[];
  extra: Item[];
  owned: Set<string>;
  savedKeys: Set<string>;
  onSave: (items: Item[], score: number, reasons: string[], occasion: Style | 'any') => void;
  onTryOn: (items: Item[]) => void;
  onOpen: (item: Item) => void;
}

const SLOTS: { c: Category; label: string; optional?: boolean }[] = [
  { c: 'top', label: 'Top' },
  { c: 'bottom', label: 'Bottom' },
  { c: 'dress', label: 'Dress', optional: true },
  { c: 'outerwear', label: 'Layer', optional: true },
  { c: 'shoes', label: 'Shoes' },
  { c: 'accessory', label: 'Extra', optional: true },
];

/** Build an outfit by hand, piece by piece, with the score updating as you go. */
export function OutfitMaker({ wardrobe, extra, owned, savedKeys, onSave, onTryOn, onOpen }: Props) {
  const pool = useMemo(() => [...wardrobe, ...extra], [wardrobe, extra]);
  const [picked, setPicked] = useState<Partial<Record<Category, Item>>>({});
  const [active, setActive] = useState<Category>('top');

  const items = sortBySlot(Object.values(picked).filter((x): x is Item => !!x));
  const { score, reasons } = useMemo(() => scoreOutfit(items), [items]);
  const complete = (picked.dress || (picked.top && picked.bottom)) && picked.shoes;
  const options = pool.filter((i) => i.category === active);

  function choose(item: Item) {
    setPicked((p) => {
      const next = { ...p };
      if (next[item.category]?.id === item.id) {
        delete next[item.category];
        return next;
      }
      next[item.category] = item;
      if (item.category === 'dress') {
        delete next.top;
        delete next.bottom;
      }
      if (item.category === 'top' || item.category === 'bottom') delete next.dress;
      return next;
    });
    // Move on to the next empty required slot.
    const order: Category[] = item.category === 'dress' ? ['shoes'] : ['top', 'bottom', 'shoes'];
    const nextSlot = order.find((c) => c !== item.category && !picked[c]);
    if (nextSlot) setActive(nextSlot);
  }

  return (
    <div className="maker">
      <section className="maker-slots">
        {SLOTS.map((s) => {
          const it = picked[s.c];
          return (
            <button key={s.c} className={`maker-slot ${active === s.c ? 'on' : ''} ${it ? 'filled' : ''}`} onClick={() => setActive(s.c)}>
              {it ? (
                <ItemArt item={it} className="mini" />
              ) : (
                <span className="mini add">
                  <Icon name="plus" size={16} />
                </span>
              )}
              <span>
                <b>{s.label}</b>
                <small>{it ? it.name : s.optional ? 'Optional' : 'Pick one'}</small>
              </span>
            </button>
          );
        })}
      </section>

      <section className="maker-options">
        {options.length === 0 ? (
          <p className="muted">Nothing in this category yet.</p>
        ) : (
          options.map((o) => (
            <button
              key={o.id}
              className={`strip-item ${picked[o.category]?.id === o.id ? 'on' : ''} ${owned.has(o.id) ? '' : 'wish'}`}
              title={o.name}
              onClick={() => choose(o)}
            >
              <ItemArt item={o} className="mini" />
            </button>
          ))
        )}
      </section>

      {items.length > 0 ? (
        <div className="maker-result">
          <OutfitCard
            items={items}
            score={complete ? score : 0}
            reasons={complete ? reasons : ['Add a top and bottom (or a dress) and shoes to score it']}
            owned={owned}
            onItemClick={onOpen}
            onShare={complete ? () => shareOutfit(items, score) : undefined}
            footer={
              <div className="actions">
                <button className="btn primary small" disabled={!complete} onClick={() => onTryOn(items)}>
                  Try on
                </button>
                <button className="btn ghost small" disabled={!complete || savedKeys.has(outfitKey(items))} onClick={() => onSave(items, score, reasons, 'any')}>
                  {savedKeys.has(outfitKey(items)) ? 'Saved' : 'Save'}
                </button>
                <button className="btn ghost small" onClick={() => (setPicked({}), setActive('top'))}>
                  Start over
                </button>
              </div>
            }
          />
        </div>
      ) : (
        <p className="muted maker-hint">Pick a piece for each slot. The score updates as you go, so you can see what works together.</p>
      )}
    </div>
  );
}
