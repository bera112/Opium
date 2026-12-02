import { useMemo, useState, type ReactNode } from 'react';
import type { Item, Season, Style } from '../types';
import { SEASONS, STYLES } from '../types';
import { currentSeason, generateOutfits } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';
import { OutfitCard } from '../components/OutfitCard';
import { Icon } from '../components/Icon';
import { PageHead } from '../components/PageHead';
import { shareOutfit } from '../lib/share';
import { MixMatch } from '../components/MixMatch';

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
  planner: ReactNode;
  saved: ReactNode;
  pack: ReactNode;
  savedCount: number;
  view: OutfitsView;
  setView: (v: OutfitsView) => void;
}

export type OutfitsView = 'mix' | 'ideas' | 'saved' | 'planner' | 'pack';

const SUBS: Record<OutfitsView, string> = {
  mix: 'Swipe a row to change that piece. Tap Keep to hold a piece while you shuffle the rest. The number is a match score out of 100.',
  ideas: 'Outfits made from your clothes. The number is a match score out of 100 for color, style and season.',
  saved: 'Outfits you saved. Give them names so they’re easy to find.',
  planner: 'Plan the days ahead and see what you wore.',
  pack: 'The fewest pieces that give you a different outfit every day of your trip.',
};


export function Outfits({ wardrobe, wishlist, owned, lock, setLock, savedKeys, onSave, onOpen, onTryOn, planner, saved, pack, savedCount, view, setView }: Props) {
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
      <PageHead title="Outfits">
        {view === 'ideas' && (
          <button className="btn primary" onClick={() => setSeed((s) => s + 1)}>
            <Icon name="shuffle" size={16} /> Shuffle
          </button>
        )}
      </PageHead>

      <div className="seg shop-seg scroll-seg" role="tablist">
        {(
          [
            ['mix', 'Mix & match'],
            ['ideas', 'Ideas'],
            ['saved', 'Saved'],
            ['planner', 'Planner'],
            ['pack', 'Pack'],
          ] as [OutfitsView, string][]
        ).map(([v, label]) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
            {label}
            {v === 'saved' && savedCount > 0 && <span className="seg-n">{savedCount}</span>}
          </button>
        ))}
      </div>
      <p className="view-hint">{SUBS[view]}</p>

      {view === 'pack' ? (
        pack
      ) : view === 'mix' ? (
        <MixMatch wardrobe={[...wardrobe, ...(mixWishlist ? extra : [])]} owned={owned} savedKeys={savedKeys} onSave={onSave} onTryOn={onTryOn} />
      ) : view === 'planner' ? (
        planner
      ) : view === 'saved' ? (
        saved
      ) : (
      <>

      <section className="toolbar builder">
        <div className="chips scroll-chips" role="group" aria-label="Occasion">
          {(['any', ...STYLES] as const).map((s) => (
            <button key={s} className={`chip ${occasion === s ? 'on' : ''}`} aria-pressed={occasion === s} onClick={() => setOccasion(s)}>
              {s === 'any' ? 'Any' : s}
            </button>
          ))}
        </div>
        <select value={season} onChange={(e) => setSeason(e.target.value as Season | 'any')} aria-label="Season">
          {(['any', ...SEASONS] as const).map((s) => (
            <option key={s} value={s}>
              {s === 'any' ? 'Any season' : s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <label className="switch">
          <input type="checkbox" checked={mixWishlist} onChange={(e) => setMixWishlist(e.target.checked)} />
          <span />
          Include wishlist{extra.length ? ` (${extra.length})` : ''}
        </label>
      </section>

      <section className="lock-strip">
        <span className="label">{lock.length ? 'Built around' : 'Build around'}</span>
        <div className="strip">
          {pickable.map((i) => {
            const on = lock.some((l) => l.id === i.id);
            return (
              <button key={i.id} className={`strip-item ${on ? 'on' : ''} ${owned.has(i.id) ? '' : 'wish'}`} title={i.name} aria-label={i.name} aria-pressed={on} onClick={() => toggleLock(i)}>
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
              onShare={() => shareOutfit(o.items, o.score)}
              footer={
                <div className="actions">
                  <button className="btn primary small" onClick={() => onTryOn(o.items)}>
                    Try on
                  </button>
                  <button className="btn ghost small" disabled={savedKeys.has(o.key)} onClick={() => onSave(o.items, o.score, o.reasons, occasion)}>
                    {savedKeys.has(o.key) ? 'Saved' : 'Save'}
                  </button>
                </div>
              }
            />
          ))}
        </div>
      )}
      </>
      )}
    </div>
  );
}
