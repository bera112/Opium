import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { Item, Season, Style } from '../types';
import { SEASONS, STYLES } from '../types';
import { currentSeason, generateOutfits } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';
import { OutfitCard } from '../components/OutfitCard';
import { FirstPieces } from '../components/FirstPieces';
import { OrbStage } from '../components/OrbStage';
import { Icon } from '../components/Icon';
import { Words, usePages, type Word } from '../components/Words';
import { MixMatch } from '../components/MixMatch';

interface Props {
  wardrobe: Item[];
  wishlist: Item[];
  owned: Set<string>;
  lock: Item[];
  setLock: (items: Item[]) => void;
  savedKeys: Set<string>;
  onSave: (items: Item[], score: number, reasons: string[], occasion: Style | 'any') => void;
  onTryOn: (items: Item[]) => void;
  planner: ReactNode;
  saved: ReactNode;
  pack: ReactNode;
  view: OutfitsView;
  setView: (v: OutfitsView) => void;
  /** Open the add form: the next step when there aren't enough clothes for an outfit. */
  onPhotos: (files: File[]) => void;
  onManual: () => void;
  /** Swiped past the first or last word: go to the neighbouring tab. */
  onEdge: (dir: 'left' | 'right') => void;
}

export type OutfitsView = 'mix' | 'ideas' | 'saved' | 'planner' | 'pack';

const WORDS: Word<OutfitsView>[] = [
  { id: 'mix', label: 'Make' },
  { id: 'saved', label: 'Saved' },
  { id: 'planner', label: 'Week' },
  { id: 'pack', label: 'Trip' },
];

const listed = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);

export function Outfits({ wardrobe, wishlist, owned, lock, setLock, savedKeys, onSave, onTryOn, planner, saved, pack, view, setView, onPhotos, onManual, onEdge }: Props) {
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

  const at: OutfitsView = view === 'ideas' ? 'mix' : view;
  const page = useRef<HTMLDivElement>(null);
  const from = usePages<OutfitsView>(page, WORDS.map((w) => w.id), at, setView, onEdge);

  return (
    <div className="page" ref={page} data-noswipe>
      <h1 className="sr-only">Outfits</h1>
      <Words words={WORDS} value={at} onChange={setView} label="Outfits" />
      <div key={view} className={from || 'view-fade'}>
      {view === 'ideas' && canDress && (
        <div className="ideas-head">
          <button className="inline-link" onClick={() => setView('mix')}>
            <Icon name="arrowLeft" size={16} /> Back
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
      {!canDress && (view === 'mix' || view === 'ideas') ? (
        <FirstPieces
          title={wardrobe.length ? 'Almost there' : 'Outfits start with three pieces'}
          text={wardrobe.length ? `Add ${listed(need.filter(([, ok]) => !ok).map(([label]) => `a ${label}`))}, and outfits start here.` : 'A top, a bottom and a pair of shoes is enough to begin. Or a dress and shoes.'}
          onPhotos={onPhotos}
          onManual={onManual}
        />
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
          <OrbStage />
          <h2>No outfits match</h2>
          <p>
            {wardrobe.length < 3
              ? 'Add at least a top, a bottom and a pair of shoes to your closet.'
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
              owned={owned}
              onLook={() => onTryOn(o.items)}
              saved={savedKeys.has(o.key)}
              onSave={() => onSave(o.items, o.score, o.reasons, occasion)}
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
