import { money, displayCurrency, price, priceValue, total } from '../lib/money';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useFlipGrid } from '../lib/motion';
import type { Category, Item, Shape } from '../types';
import { CATEGORIES, CATEGORY_LABEL } from '../types';
import { CATALOG } from '../lib/data';
import { matchStats, type MatchStats } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';
import { Icon } from '../components/Icon';
import { PageHead } from '../components/PageHead';

interface Props {
  wardrobe: Item[];
  wishlist: Item[];
  owned: Set<string>;
  wished: Set<string>;
  category: Category | 'all';
  setCategory: (c: Category | 'all') => void;
  onOpen: (item: Item) => void;
  onAddFind: () => void;
  onToggleWish: (item: Item) => void;
  view: 'catalog' | 'live';
  setView: (v: 'catalog' | 'live') => void;
  liveNew: number;
  live: ReactNode;
  /** Item ids in the recommender's order (best first). */
  rank?: string[];
}

type Sort = 'match' | 'value' | 'low' | 'high';

/** Pieces most often worn by people who own at least one of them. */
const ONE_FAMILY = new Set<Shape>(['dress', 'jumpsuit', 'skirt', 'blouse', 'heels', 'flats']);

/** Price per new outfit, in your currency: the number that stops impulse buys. */
export function perOutfit(i: Item, outfits: number): string | undefined {
  const v = priceValue(i);
  if (v == null || !outfits) return undefined;
  const each = v / outfits;
  // Under 10, keep the cents: $25 for 100 outfits is $0.25 each, not $0.
  const amount = each < 10 ? Math.round(each * 100) / 100 : Math.round(each);
  return money(amount, i.id.startsWith('shop-') ? displayCurrency() : (i.currency ?? 'USD'));
}

export function Shop({ wardrobe, wishlist, owned, wished, category, setCategory, onOpen, onAddFind, onToggleWish, view, setView, liveNew, live, rank }: Props) {
  const [sort, setSort] = useState<Sort>('match');
  const [onlyWish, setOnlyWish] = useState(false);
  const [q, setQ] = useState('');

  const items = useMemo(() => {
    const catalogIds = new Set(CATALOG.map((c) => c.id));
    const finds = wishlist.filter((w) => !catalogIds.has(w.id));
    return [...finds, ...CATALOG].filter((i) => !owned.has(i.id));
  }, [wishlist, owned]);

  const stats = useMemo(() => {
    const m = new Map<string, MatchStats & { rel: number }>();
    const raw = items.map((i) => [i, matchStats(i, wardrobe)] as const);
    // Compare each piece with others of its kind: a scarf "goes with everything"
    // by nature, so it should compete with scarves, not with jeans.
    const best = new Map<string, number>();
    for (const [i, s] of raw) best.set(i.category, Math.max(best.get(i.category) ?? 0, s.outfits));
    for (const [i, s] of raw) m.set(i.id, { ...s, rel: s.outfits / Math.max(1, best.get(i.category)!) });
    return m;
  }, [items, wardrobe]);

  // Rank pieces like the ones you already wear first: a closet with no dresses or heels
  // probably isn't shopping for them (they're still listed, just lower).
  const ownedShapes = useMemo(() => new Set(wardrobe.map((i) => i.shape)), [wardrobe]);
  const familiar = (i: Item) => !ONE_FAMILY.has(i.shape) || [...ONE_FAMILY].some((s) => ownedShapes.has(s));

  const rankOf = useMemo(() => new Map((rank ?? []).map((id, n) => [id, n])), [rank]);

  const shown = items
    .filter((i) => category === 'all' || i.category === category)
    .filter((i) => !onlyWish || wished.has(i.id))
    .filter((i) => !q || `${i.name} ${i.store ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => {
      if (sort === 'low') return (priceValue(a) ?? 0) - (priceValue(b) ?? 0);
      if (sort === 'high') return (priceValue(b) ?? 0) - (priceValue(a) ?? 0);
      const sa = stats.get(a.id)!;
      const sb = stats.get(b.id)!;
      const cost = (i: Item, s: MatchStats) => (s.outfits ? (priceValue(i) ?? 0) / s.outfits : Infinity);
      if (sort === 'value') return cost(a, sa) - cost(b, sb);
      if (rank?.length) {
        const ra = rankOf.get(a.id) ?? Infinity;
        const rb = rankOf.get(b.id) ?? Infinity;
        if (ra !== rb) return ra - rb;
      }
      // Accessories go with almost anything, so let core pieces lead the ranking.
      // Ties (common in small closets) go to the better value.
      const w = (i: Item) => (i.category === 'accessory' ? 0.85 : 1) * (familiar(i) ? 1 : 0.6);
      return sb.rel * w(b) - sa.rel * w(a) || sb.outfits - sa.outfits || cost(a, sa) - cost(b, sb);
    });

  const wishTotal = total(wishlist.filter((w) => !owned.has(w.id)));
  const grid = useRef<HTMLDivElement>(null);
  useFlipGrid(grid, view === 'catalog' ? shown.map((i) => i.id).join(',') : 'live');

  return (
    <div>
      <PageHead
        title="Shop"
        sub={view === 'live' ? 'New from stores, picked for you' : 'Ranked for you and your closet'}
      >
        <button className="btn primary head-btn" onClick={onAddFind} aria-label="Add from a store" title="Add from a store">
          <Icon name="plus" size={17} /> <span className="hide-sm">Add from a store</span>
        </button>
      </PageHead>

      <div className="seg shop-seg" role="tablist">
        <button role="tab" aria-selected={view === 'catalog'} className={view === 'catalog' ? 'on' : ''} onClick={() => setView('catalog')}>
          Ideas
        </button>
        <button role="tab" aria-selected={view === 'live'} className={view === 'live' ? 'on' : ''} onClick={() => setView('live')}>
          New from stores {liveNew > 0 && <span className="count">{liveNew}</span>}
        </button>
      </div>

      <div key={view} className="view-fade">
      {view === 'live' ? (
        live
      ) : (
      <>

      <div className="toolbar">
        <div className="chips scroll-chips" role="group" aria-label="Show">
          <button className={`chip ${category === 'all' ? 'on' : ''}`} aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
            All
          </button>
          {CATEGORIES.map((c) => (
            <button key={c} className={`chip ${category === c ? 'on' : ''}`} aria-pressed={category === c} onClick={() => setCategory(c)}>
              {CATEGORY_LABEL[c]}
            </button>
          ))}
          <button data-noglide className={`chip heart ${onlyWish ? 'on' : ''}`} aria-pressed={onlyWish} onClick={() => setOnlyWish(!onlyWish)}>
            <Icon name="heart" size={14} filled={onlyWish} /> Wishlist {wished.size ? `${[...wished].filter((id) => !owned.has(id)).length}` : ''}
            {onlyWish && wishTotal ? ` · ${wishTotal}` : ''}
          </button>
        </div>
        <label className="search">
          <Icon name="search" size={16} />
          <input type="search" placeholder="Search ideas" aria-label="Search ideas" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="match">For you</option>
          <option value="value">Best value per outfit</option>
          <option value="low">Price: low to high</option>
          <option value="high">Price: high to low</option>
        </select>
      </div>

      {shown.length === 0 && <p className="empty">Nothing here yet.</p>}
      <div className="item-grid shop" ref={grid}>
        {shown.map((i) => {
          const s = stats.get(i.id)!;
          return (
            <div key={i.id} data-flip-id={i.id} className="item-card shop-card">
              <button className="card-hit" onClick={() => onOpen(i)} aria-label={`Open ${i.name}`} />

              <button
                className={`heart-btn ${wished.has(i.id) ? 'on' : ''}`}
                onClick={() => onToggleWish(i)}
                aria-label={wished.has(i.id) ? `Remove ${i.name} from wishlist` : `Add ${i.name} to wishlist`}
                aria-pressed={wished.has(i.id)}
              >
                <Icon name="heart" size={17} filled={wished.has(i.id)} />
              </button>
              <ItemArt item={i} />
              <span className="name">{i.name}</span>
              <span className="sub">
                {[i.store, i.price != null ? (i.store ? price(i) : `~${price(i)}`) : undefined, s.outfits ? `+${s.outfits} outfits` : undefined].filter(Boolean).join(' · ')}
              </span>
            </div>
          );
        })}
      </div>
      </>
      )}
      </div>
    </div>
  );
}
