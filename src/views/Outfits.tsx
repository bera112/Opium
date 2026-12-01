import { useMemo, useState } from 'react';
import type { Item, Season, Style } from '../types';
import { SEASONS, STYLES } from '../types';
import { generateOutfits } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';
import { OutfitCard } from '../components/OutfitCard';

interface Props {
  wardrobe: Item[];
  wishlist: Item[];
  owned: Set<string>;
  lock: Item[];
  setLock: (items: Item[]) => void;
  savedKeys: Set<string>;
  onSave: (items: Item[], score: number, reasons: string[], occasion: Style | 'any') => void;
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
}

function currentSeason(): Season {
  const m = new Date().getMonth();
  return m < 2 || m === 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'fall';
}

export function Outfits({ wardrobe, wishlist, owned, lock, setLock, savedKeys, onSave, onOpen, onTryOn }: Props) {
  const [occasion, setOccasion] = useState<Style | 'any'>('any');
  const [season, setSeason] = useState<Season | 'any'>(currentSeason());
  const [mixWishlist, setMixWishlist] = useState(false);
  const [seed, setSeed] = useState(1);

  const extra = useMemo(() => wishlist.filter((w) => !owned.has(w.id)), [wishlist, owned]);
  const pool = useMemo(() => (mixWishlist ? [...wardrobe, ...extra] : wardrobe), [wardrobe, extra, mixWishlist]);
  const outfits = useMemo(() => generateOutfits(pool, { occasion, season, lock, seed, limit: 12 }), [pool, occasion, season, lock, seed]);

  const toggleLock = (item: Item) => {
    if (lock.some((l) => l.id === item.id)) setLock(lock.filter((l) => l.id !== item.id));
    else setLock([...lock.filter((l) => l.category !== item.category), item]);
  };
  const pickable = mixWishlist ? [...wardrobe, ...extra] : wardrobe;

  return (
    <div>
      <section className="builder-controls">
        <div className="control">
          <span>Occasion</span>
          <div className="chips">
            {(['any', ...STYLES] as const).map((s) => (
              <button key={s} className={`chip ${occasion === s ? 'on' : ''}`} onClick={() => setOccasion(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="control">
          <span>Season</span>
          <div className="chips">
            {(['any', ...SEASONS] as const).map((s) => (
              <button key={s} className={`chip ${season === s ? 'on' : ''}`} onClick={() => setSeason(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="control row-end">
          <label className="switch">
            <input type="checkbox" checked={mixWishlist} onChange={(e) => setMixWishlist(e.target.checked)} />
            <span />
            Mix in wishlist pieces {extra.length ? `(${extra.length})` : ''}
          </label>
          <button className="btn primary" onClick={() => setSeed((s) => s + 1)}>
            ↻ Shuffle
          </button>
        </div>
      </section>

      <section className="lock-strip">
        <span className="label">{lock.length ? 'Building around:' : 'Build around a piece (optional):'}</span>
        <div className="strip">
          {pickable.map((i) => {
            const on = lock.some((l) => l.id === i.id);
            return (
              <button key={i.id} className={`strip-item ${on ? 'on' : ''} ${owned.has(i.id) ? '' : 'wish'}`} title={i.name} onClick={() => toggleLock(i)}>
                <ItemArt item={i} className="mini" />
              </button>
            );
          })}
        </div>
        {lock.length > 0 && (
          <button className="link" onClick={() => setLock([])}>
            Clear
          </button>
        )}
      </section>

      {outfits.length === 0 ? (
        <div className="empty-state">
          <h2>No outfits match</h2>
          <p>
            {wardrobe.length < 3
              ? 'Add at least a top, a bottom and a pair of shoes to your wardrobe.'
              : 'Try another occasion or season, unlock a piece, or mix in your wishlist.'}
          </p>
        </div>
      ) : (
        <div className="outfit-grid">
          {outfits.map((o) => (
            <OutfitCard
              key={o.key}
              items={o.items}
              score={o.score}
              reasons={o.reasons}
              owned={owned}
              onItemClick={onOpen}
              footer={
                <div className="actions">
                  <button className="btn primary small" onClick={() => onTryOn(o.items)}>
                    Try on
                  </button>
                  <button className="btn ghost small" disabled={savedKeys.has(o.key)} onClick={() => onSave(o.items, o.score, o.reasons, occasion)}>
                    {savedKeys.has(o.key) ? '✓ Saved' : '+ Save'}
                  </button>
                </div>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
