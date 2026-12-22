import { useEffect, useMemo, useRef, useState } from 'react';
import { useGridAura } from '../lib/aura';
import { useFlipGrid } from '../lib/motion';
import type { Category, Item } from '../types';
import { CATEGORIES, CATEGORY_LABEL } from '../types';
import { PALETTE, colorName } from '../lib/colors';
import { plural } from '../lib/outfits';
import { FilePick } from '../components/FilePick';
import { SEASONS, type Season } from '../types';
import { ItemArt } from '../components/GarmentArt';
import { Icon } from '../components/Icon';
import { OrbStage } from '../components/OrbStage';
import { Words, usePages, type Word } from '../components/Words';
import type { CloudStatus } from '../lib/cloud';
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
  onRestore?: (file: File) => void;
  restorePending?: { count: number; confirm: () => void; cancel: () => void };
  /** Off in "buy less" mode: gaps suggest adding what you own instead of shopping. */
  shopNudges?: boolean;
  /** What you logged today (shown instead of a new suggestion). */
  loggedToday?: Item[];
  plannedTomorrow?: Item[];
  onPlanTomorrow: () => void;
  onUndoWear?: () => void;
  onSearch: () => void;
  /** Swiped past the first or last word: go to the neighbouring tab. */
  onEdge: (dir: 'left' | 'right') => void;
}

type Sort = 'recent' | 'most' | 'least' | 'name';
const SORTS: Record<Sort, string> = { recent: 'Newest first', most: 'Most worn', least: 'Least worn', name: 'Name A–Z' };


const SAMPLE_IDS = new Set(STARTER_WARDROBE.map((i) => i.id));
const DAYS = 24 * 3600 * 1000;

export function Wardrobe({ wardrobe, onAdd, onOpen, onLoadStarter, onClear, sampleNoticeHidden, onHideSample, onBulk, onAllBack, onSearch, onEdge }: Props) {
  const away = wardrobe.filter((i) => i.away);
  const [filter, setFilter] = useState<Category | 'all' | 'away'>('all');
  const [color, setColor] = useState('all');
  const [season, setSeason] = useState<Season | 'all'>('all');
  const [sort, setSort] = useState<Sort>('recent');
  const [showFilters, setShowFilters] = useState(false);
  const [showStats, setShowStats] = useState(false);
  // One line of stats up front (Whering reviewers asked for stats to be easier to find).
  const glance = useMemo(() => {
    const now = Date.now();
    const here = wardrobe.filter((i) => !i.away);
    // Only pieces you've had for over a month count as "not worn": nothing is idle on day one.
    const idle = here.filter((i) => (i.lastWorn ? now - i.lastWorn > 30 * DAYS : !!i.addedAt && now - i.addedAt > 30 * DAYS)).length;
    const wornNow = here.filter((i) => i.lastWorn && now - i.lastWorn < 30 * DAYS).length;
    const sorted = [...here].sort((a, b) => (b.worn ?? 0) - (a.worn ?? 0));
    const top = sorted[0];
    const tie = top?.worn && sorted[1]?.worn === top.worn;
    const parts = [idle ? `${plural(idle, 'piece')} not worn in 30 days` : wornNow ? `${plural(wornNow, 'piece')} worn this month` : `${plural(here.length, 'piece')} ready to wear`];
    if (top?.worn && !tie) parts.push(`most worn: ${top.name.toLowerCase()}`);
    return parts.join(' · ');
  }, [wardrobe]);


  // The closet's own colors, most common first: a row of swatches that filter the grid.
  const colors = useMemo(() => {
    const m = new Map<string, { hex: string; n: number }>();
    for (const i of wardrobe) {
      const name = colorName(i.color);
      const e = m.get(name);
      if (e) e.n++;
      else m.set(name, { hex: PALETTE.find((p) => p.name === name)?.hex ?? i.color, n: 1 });
    }
    return [...m].sort((a, b) => b[1].n - a[1].n).map(([name, v]) => ({ name, hex: v.hex }));
  }, [wardrobe]);
  const shown = wardrobe
    .filter(
      (i) =>
        (filter === 'all' || (filter === 'away' ? i.away : i.category === filter)) &&
        (color === 'all' || colorName(i.color) === color) &&
        (season === 'all' || !i.seasons.length || i.seasons.includes(season)),
    )
    .sort((a, b) =>
      sort === 'most' ? (b.worn ?? 0) - (a.worn ?? 0) : sort === 'least' ? (a.worn ?? 0) - (b.worn ?? 0) : sort === 'name' ? a.name.localeCompare(b.name) : 0,
    );
  const filtering = season !== 'all' || sort !== 'recent' || color !== 'all';
  const grid = useRef<HTMLDivElement>(null);
  useFlipGrid(grid, shown.map((i) => i.id).join(','));
  useGridAura(grid, shown.map((i) => i.id).join(','));
  type Show = Category | 'all' | 'away';
  const words: Word<Show>[] = [
    { id: 'all', label: 'All' },
    ...CATEGORIES.filter((c) => wardrobe.some((i) => i.category === c)).map((c) => ({ id: c, label: CATEGORY_LABEL[c] })),
    ...(away.length ? [{ id: 'away' as const, label: 'Laundry' }] : []),
  ];
  // The last piece of a kind can leave; its word goes with it, so show everything again.
  const gone = !words.some((w) => w.id === filter);
  useEffect(() => {
    if (gone) setFilter('all');
  }, [gone, setFilter]);
  const page = useRef<HTMLDivElement>(null);
  const from = usePages<Show>(page, words.map((w) => w.id), filter, setFilter, onEdge);

  if (!wardrobe.length) {
    return (
      <div className="empty-state">
        <OrbStage />
        <h2>No clothes yet</h2>
        <p>Add what you own. A photo is enough.</p>
        <div className="actions center">
          <button className="btn primary" onClick={onAdd}>
            <Icon name="plus" size={16} /> Add your first piece
          </button>
          <FilePick className="btn ghost" accept="image/*" multiple onFiles={onBulk}>
            <Icon name="camera" size={16} /> Add several photos
          </FilePick>
          <button className="btn ghost" onClick={onLoadStarter}>
            Load a sample wardrobe
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page" ref={page} data-noswipe>
      <h1 className="sr-only">Closet</h1>

      <Words words={words} value={filter} onChange={setFilter} label="Show">
        <button className={`icon-btn filter-btn ${filtering ? 'active' : ''}`} aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)} aria-label={filtering ? 'Search and filters, on' : 'Search and filters'} title="Search and filters">
          <Icon name="sliders" size={17} />
          {filtering && <span className="dot" aria-hidden />}
        </button>
      </Words>
      {showFilters && (
        <div className="filters">
          <button className="search-open" onClick={onSearch}>
            <Icon name="search" size={18} /> Search your clothes
          </button>
      {colors.length > 1 && (
        <div className="closet-colors" role="group" aria-label="Color">
          {colors.map((c) => (
            <button
              key={c.name}
              className={`cswatch ${color === c.name ? 'on' : ''}`}
              style={{ '--c': c.hex } as React.CSSProperties}
              aria-pressed={color === c.name}
              aria-label={c.name}
              title={c.name}
              onClick={() => setColor(color === c.name ? 'all' : c.name)}
            />
          ))}
        </div>
      )}
          <label>
            Season
            <select value={season} onChange={(e) => setSeason(e.target.value as Season | 'all')}>
              <option value="all">Any season</option>
              {SEASONS.map((x) => (
                <option key={x} value={x}>
                  {x[0].toUpperCase() + x.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {(Object.keys(SORTS) as Sort[]).map((x) => (
                <option key={x} value={x}>
                  {SORTS[x]}
                </option>
              ))}
            </select>
          </label>
          {wardrobe.length > 0 && (
            <button className="btn ghost small" onClick={() => setShowStats(!showStats)} aria-expanded={showStats} title={glance}>
              {showStats ? 'Hide stats' : 'Stats'}
            </button>
          )}
          {filtering && (
            <button className="btn ghost small" onClick={() => (setSeason('all'), setSort('recent'), setColor('all'))}>
              Reset
            </button>
          )}
        </div>
      )}
      {showStats && <WardrobeStats wardrobe={wardrobe} onOpen={onOpen} />}
      {(filtering || !shown.length) && (
        <p className="muted tiny result-count" role="status">
          {shown.length ? `Showing ${plural(shown.length, 'piece')}` : 'Nothing matches. Reset the filters to see everything.'}
        </p>
      )}

      {filter === 'away' && (
        <button className="btn ghost small" onClick={() => (onAllBack(), setFilter('all'))}>
          Everything is clean
        </button>
      )}

      <div className={`item-grid stage ${from}`} ref={grid}>
        {shown.map((i) => (
          <button key={i.id} data-flip-id={i.id} className="item-card bare" aria-label={i.name} title={i.name} onClick={() => onOpen(i)}>
            <ItemArt item={i} />
            {i.away && <span className="flag away">In the laundry</span>}
          </button>
        ))}
      </div>
      {!sampleNoticeHidden && wardrobe.length > 0 && wardrobe.every((i) => SAMPLE_IDS.has(i.id)) && (
        <p className="sample-note quiet">
          Sample clothes.{' '}
          <button className="inline-link strong" onClick={onClear}>
            Start your own
          </button>
          {' · '}
          <button className="inline-link" onClick={onHideSample}>
            Keep them
          </button>
        </p>
      )}
    </div>
  );
}
