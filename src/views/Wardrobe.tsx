import { useMemo, useState } from 'react';
import type { Category, Item } from '../types';
import { CATEGORIES, CATEGORY_LABEL, SHAPES } from '../types';
import { colorName } from '../lib/colors';
import { GOOD, generateOutfits } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';
import { Icon } from '../components/Icon';
import { PageHead } from '../components/PageHead';
import type { CloudStatus } from '../lib/cloud';
import { TodayCard } from '../components/TodayCard';
import { WardrobeStats } from '../components/WardrobeStats';
import type { Place } from '../lib/weather';
import { STARTER_WARDROBE } from '../lib/data';

interface Props {
  wardrobe: Item[];
  onAdd: () => void;
  onOpen: (item: Item) => void;
  onShopCategory: (c: Category) => void;
  onLoadStarter: () => void;
  onClear: () => void;
  cloud?: CloudStatus;
  wornToday?: string;
  sampleNoticeHidden?: boolean;
  onWear: (ids: string[]) => void;
  onTryOn: (items: Item[]) => void;
  onHideSample: () => void;
  onBulk: (files: File[]) => void;
  onAllBack: () => void;
  plannedToday?: Item[];
  weatherPlace?: Place;
  onSetupWeather: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  restorePending?: { count: number; confirm: () => void; cancel: () => void };
}

const SAMPLE_IDS = new Set(STARTER_WARDROBE.map((i) => i.id));
const DAYS = 24 * 3600 * 1000;

export function Wardrobe({ wardrobe, onAdd, onOpen, onShopCategory, onLoadStarter, onClear, cloud = 'off', wornToday, sampleNoticeHidden, onWear, onTryOn, onHideSample, onBulk, onAllBack, plannedToday, weatherPlace, onSetupWeather, onBackup, onRestore, restorePending }: Props) {
  const away = wardrobe.filter((i) => i.away);
  const [filter, setFilter] = useState<Category | 'all' | 'away'>('all');
  const [q, setQ] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showStats, setShowStats] = useState(false);

  const insights = useMemo(() => {
    const all = generateOutfits(wardrobe, { includeAccessories: false, diverse: false, limit: Infinity });
    const good = all.filter((o) => o.score >= GOOD);
    const uses = new Map<string, number>();
    for (const o of good) for (const i of o.items) uses.set(i.id, (uses.get(i.id) ?? 0) + 1);
    const ranked = [...wardrobe].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
    const count = (c: Category) => wardrobe.filter((i) => i.category === c).length;
    const gaps: { c: Category; text: string }[] = [];
    if (!count('top') && !count('dress')) gaps.push({ c: 'top', text: 'No tops yet. Everything starts here.' });
    if (!count('bottom') && !count('dress')) gaps.push({ c: 'bottom', text: 'Add bottoms to start making outfits.' });
    if (!count('shoes')) gaps.push({ c: 'shoes', text: 'No shoes yet, so outfits feel unfinished.' });
    if (!count('outerwear')) gaps.push({ c: 'outerwear', text: 'A jacket or coat would unlock cold-weather looks.' });
    if (count('top') && count('bottom') && count('top') > count('bottom') * 2.5)
      gaps.push({ c: 'bottom', text: 'Lots of tops, few bottoms. One more pair multiplies your outfits.' });
    if (count('bottom') && count('top') && count('bottom') > count('top') * 2)
      gaps.push({ c: 'top', text: 'More bottoms than tops. A versatile top goes a long way.' });
    const unused = wardrobe.filter((i) => i.category !== 'accessory' && !uses.get(i.id));
    // Once someone logs what they wear, point out what's been sitting in the closet.
    const tracking = wardrobe.some((i) => i.worn);
    const idle = tracking
      ? wardrobe
          .filter((i) => i.category !== 'accessory' && (!i.lastWorn || Date.now() - i.lastWorn > 30 * DAYS))
          .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0))
          .slice(0, 3)
      : [];
    return { outfits: good.length, mvp: ranked[0] && uses.get(ranked[0].id) ? ranked[0] : undefined, mvpUses: ranked[0] ? uses.get(ranked[0].id) ?? 0 : 0, gaps, unused, idle };
  }, [wardrobe]);

  const shown = wardrobe.filter(
    (i) => (filter === 'all' || (filter === 'away' ? i.away : i.category === filter)) && (!q || q.toLowerCase().split(/\s+/).every((w) => `${i.name} ${i.brand ?? ''} ${colorName(i.color)} ${SHAPES[i.shape].label} ${CATEGORY_LABEL[i.category]} ${i.styles.join(' ')}`.toLowerCase().includes(w))),
  );

  if (!wardrobe.length) {
    return (
      <div className="empty-state">
        <h2>Your closet is empty</h2>
        <p>Add the clothes you own. Snap a photo or pick a type and color, and Hanger builds outfits from them and tells you which new pieces are worth buying.</p>
        <div className="actions center">
          <button className="btn primary" onClick={onAdd}>
            <Icon name="plus" size={16} /> Add your first piece
          </button>
          <label className="btn ghost">
            <Icon name="camera" size={16} /> Add several photos
            <input type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files?.length && onBulk(Array.from(e.target.files))} />
          </label>
          <button className="btn ghost" onClick={onLoadStarter}>
            Load a sample wardrobe
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title="Closet"
        sub={
          <>
            {wardrobe.length} pieces that make <b>{insights.outfits.toLocaleString()}</b> great outfits
          </>
        }
      >
        <label className="btn ghost" title="Add several photos at once">
          <Icon name="camera" size={16} /> <span className="hide-sm">Add photos</span>
          <input type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files?.length && onBulk(Array.from(e.target.files))} />
        </label>
        <button className="btn primary" onClick={onAdd}>
          <Icon name="plus" size={16} /> Add item
        </button>
      </PageHead>

      {!sampleNoticeHidden && wardrobe.length > 0 && wardrobe.every((i) => SAMPLE_IDS.has(i.id)) && (
        <div className="sample-note">
          <span>
            This is a <b>sample closet</b> so you can try things out. Add your own clothes, or start with an empty wardrobe.
          </span>
          <span className="actions">
            <button className="btn primary small" onClick={onAdd}>
              <Icon name="plus" size={14} /> Add my clothes
            </button>
            <button className="btn ghost small" onClick={onClear}>
              Start empty
            </button>
            <button className="btn ghost small icon-only" onClick={onHideSample} aria-label="Dismiss">
              <Icon name="close" size={14} />
            </button>
          </span>
        </div>
      )}

      <TodayCard planned={plannedToday} place={weatherPlace} onSetupWeather={onSetupWeather} wardrobe={wardrobe.filter((i) => !i.away)} wornToday={wornToday} onWear={onWear} onTryOn={onTryOn} onOpen={onOpen} />

      {(insights.mvp || insights.gaps.length > 0 || insights.idle.length > 0) && (
        <section className="insights">
          {insights.mvp && (
            <button className="insight mvp" onClick={() => onOpen(insights.mvp!)}>
              <ItemArt item={insights.mvp} className="mini" />
              <span>
                <b>{insights.mvp.name}</b> is your most versatile piece, in {insights.mvpUses} combos.
              </span>
            </button>
          )}
          {insights.idle.length > 0 && (
            <div className="insight idle">
              <span>Not worn in a month:</span>
              <span className="idle-row">
                {insights.idle.map((i) => (
                  <button key={i.id} onClick={() => onOpen(i)} title={i.name}>
                    <ItemArt item={i} className="mini" />
                  </button>
                ))}
              </span>
            </div>
          )}
          {insights.gaps.slice(0, 2).map((g) => (
            <button key={g.text} className="insight gap" onClick={() => onShopCategory(g.c)}>
              <span>{g.text}</span>
              <span className="go">
                Shop {CATEGORY_LABEL[g.c].toLowerCase()} <Icon name="arrowRight" size={15} />
              </span>
            </button>
          ))}
        </section>
      )}

      <div className="stats-toggle">
        <button className="link" onClick={() => setShowStats(!showStats)} aria-expanded={showStats}>
          {showStats ? 'Hide wardrobe stats' : 'Show wardrobe stats'}
        </button>
      </div>
      {showStats && <WardrobeStats wardrobe={wardrobe} onOpen={onOpen} />}

      <div className="toolbar">
        <div className="chips">
          <button className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
            All {wardrobe.length}
          </button>
          {CATEGORIES.map((c) => {
            const n = wardrobe.filter((i) => i.category === c).length;
            return n ? (
              <button key={c} className={`chip ${filter === c ? 'on' : ''}`} onClick={() => setFilter(c)}>
                {CATEGORY_LABEL[c]} {n}
              </button>
            ) : null;
          })}
          {away.length > 0 && (
            <button className={`chip ${filter === 'away' ? 'on' : ''}`} onClick={() => setFilter('away')}>
              In the wash {away.length}
            </button>
          )}
          {filter === 'away' && (
            <button className="chip" onClick={() => (onAllBack(), setFilter('all'))}>
              All clean
            </button>
          )}
        </div>
        <label className="search">
          <Icon name="search" size={16} />
          <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <div className="item-grid">
        {shown.map((i) => (
          <button key={i.id} className="item-card" onClick={() => onOpen(i)}>
            <ItemArt item={i} />
            <span className="name">{i.name}</span>
            <span className="sub">{i.brand ?? CATEGORY_LABEL[i.category]}</span>
            {i.away ? <span className="flag away">In the wash</span> : insights.unused.includes(i) && <span className="flag">No matches yet</span>}
          </button>
        ))}
      </div>
      <p className="footer-note">
        {cloud === 'synced' ? 'Saved privately to your account.' : cloud === 'saving' ? 'Saving…' : cloud === 'loading' ? 'Loading your wardrobe…' : cloud === 'error' ? 'Couldn’t reach your saved wardrobe; changes stay in this browser for now.' : 'Saved in this browser only.'}{' '}
        {confirmClear ? (
          <>
            Remove every item, wishlist entry and saved outfit?{' '}
            <button className="link" onClick={() => (setConfirmClear(false), onClear())}>
              Yes, clear everything
            </button>{' '}
            <button className="link muted-link" onClick={() => setConfirmClear(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button className="link" onClick={() => setConfirmClear(true)}>
            Clear everything
          </button>
        )}
      </p>
      <p className="footer-note backup">
        {restorePending ? (
          <>
            Replace your wardrobe with the backup ({restorePending.count} pieces)?{' '}
            <button className="link" onClick={restorePending.confirm}>
              Yes, restore it
            </button>{' '}
            <button className="link muted-link" onClick={restorePending.cancel}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button className="link" onClick={onBackup}>
              Back up to a file
            </button>
            {' · '}
            <label className="link">
              Restore from a backup
              <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && onRestore(e.target.files[0])} />
            </label>
          </>
        )}
      </p>
    </div>
  );
}
