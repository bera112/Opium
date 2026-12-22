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
  /** Open the add form: the next step when there aren't enough clothes for an outfit. */
  onAdd?: () => void;
}

export type OutfitsView = 'mix' | 'ideas' | 'saved' | 'planner' | 'pack';

export function Outfits({ wardrobe, wishlist, owned, lock, setLock, savedKeys, onSave, onOpen, onTryOn, planner, saved, pack, savedCount, view, setView, onAdd }: Props) {
  const [occasion, setOccasion] = useState<Style | 'any'>('any');
  const [season, setSeason] = useState<Season | 'any'>(currentSeason());
  const [mixWishlist, setMixWishlist] = useState(false);
  const [seed, setSeed] = useState(1);
  const [tune, setTune] = useState(false);
  const tuned = occasion !== 'any' || mixWishlist || lock.length > 0;

  const extra = useMemo(() => wishlist.filter((w) => !owned.has(w.id)), [wishlist, owned]);
  const pool = useMemo(() => (mixWishlist ? [...wardrobe, ...extra] : wardrobe), [wardrobe, extra, mixWishlist]);
  const outfits = useMemo(() => generateOutfits(pool, { occasion, season, lock, seed, limit: 6 }), [pool, occasion, season, lock, seed]);

  const toggleLock = (item: Item) => {
    if (lock.some((l) => l.id === item.id)) setLock(lock.filter((l) => l.id !== item.id));
    else setLock([...lock.filter((l) => l.category !== item.category), item]);
  };
  const has = (c: Item['category']) => wardrobe.some((i) => i.category === c);
  const canDress = (has('dress') || (has('top') && has('bottom'))) && has('shoes');
  const need: [string, boolean][] = [['top', has('top') || has('dress')], ['bottom', has('bottom') || has('dress')], ['pair of shoes', has('shoes')]];
  const pickable = mixWishlist ? [...wardrobe, ...extra] : wardrobe;

  return (
    <div>
      <PageHead title="Outfits" />

      <div className="seg shop-seg" role="tablist">
        {(
          [
            ['mix', 'Make', ['mix', 'ideas']],
            ['saved', 'Saved', ['saved']],
            ['planner', 'Plan', ['planner', 'pack']],
          ] as [OutfitsView, string, OutfitsView[]][]
        ).map(([v, label, group]) => (
          <button key={v} role="tab" aria-selected={group.includes(view)} className={group.includes(view) ? 'on' : ''} onClick={() => !group.includes(view) && setView(v)}>
            {label}
            {v === 'saved' && savedCount > 0 && <span className="seg-n">{savedCount}</span>}
          </button>
        ))}
      </div>
      <div key={view} className="view-fade">
      {view === 'ideas' && canDress && (
        <div className="ideas-head">
          <button className="inline-link" onClick={() => setView('mix')}>
            <Icon name="arrowLeft" size={16} /> Make your own
          </button>
          <span className="actions">
            <button className={`icon-btn filter-btn ${tuned ? 'active' : ''}`} aria-expanded={tune} aria-label={tuned ? 'Occasion and pieces, on' : 'Occasion and pieces'} title="Occasion and pieces" onClick={() => setTune(!tune)}>
              <Icon name="sliders" size={17} />
              {tuned && <span className="dot" aria-hidden />}
            </button>
            <button className="btn primary small" onClick={() => setSeed((s) => s + 1)}>
              <Icon name="shuffle" size={15} /> Shuffle
            </button>
          </span>
        </div>
      )}
      {(view === 'planner' || view === 'pack') && (
        <div className="sub-switch" role="group" aria-label="Plan">
          <button className={`inline-link ${view === 'planner' ? 'on' : ''}`} aria-pressed={view === 'planner'} onClick={() => setView('planner')}>
            This week
          </button>
          <button className={`inline-link ${view === 'pack' ? 'on' : ''}`} aria-pressed={view === 'pack'} onClick={() => setView('pack')}>
            A trip
          </button>
        </div>
      )}

      {!canDress && (view === 'mix' || view === 'ideas') ? (
        <div className="empty-state next-step">
          <h2>Outfits start with three pieces</h2>
          <p>Add a top, a bottom and a pair of shoes, or a dress and shoes. Each takes about 10 seconds.</p>
          <p className="muted tiny">
            Still needed: {need.filter(([, ok]) => !ok).map(([label]) => `a ${label}`).join(', ')}.
          </p>
          {onAdd && (
            <button className="btn primary" onClick={onAdd}>
              <Icon name="plus" size={16} /> Add a piece
            </button>
          )}
        </div>
      ) : view === 'pack' ? (
        pack
      ) : view === 'mix' ? (
        <MixMatch wardrobe={[...wardrobe, ...(mixWishlist ? extra : [])]} owned={owned} savedKeys={savedKeys} onSave={onSave} onTryOn={onTryOn} onIdeas={() => setView('ideas')} />
      ) : view === 'planner' ? (
        planner
      ) : view === 'saved' ? (
        saved
      ) : (
      <>

      {tune && (
        <div className="tune">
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
        </div>
      )}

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
                    Style it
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
    </div>
  );
}
