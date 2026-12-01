import { useMemo, useState } from 'react';
import type { Category, Item } from '../types';
import { CATEGORIES, CATEGORY_LABEL } from '../types';
import { CATALOG } from '../lib/data';
import { matchStats, type MatchStats } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';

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
}

type Sort = 'match' | 'low' | 'high';

export function Shop({ wardrobe, wishlist, owned, wished, category, setCategory, onOpen, onAddFind, onToggleWish }: Props) {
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

  const shown = items
    .filter((i) => category === 'all' || i.category === category)
    .filter((i) => !onlyWish || wished.has(i.id))
    .filter((i) => !q || `${i.name} ${i.store ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => {
      if (sort === 'low') return (a.price ?? 0) - (b.price ?? 0);
      if (sort === 'high') return (b.price ?? 0) - (a.price ?? 0);
      const sa = stats.get(a.id)!;
      const sb = stats.get(b.id)!;
      // Accessories go with almost anything, so let core pieces lead the ranking.
      const w = (i: Item) => (i.category === 'accessory' ? 0.85 : 1);
      return sb.rel * w(b) - sa.rel * w(a) || sb.partners - sa.partners;
    });

  const wishTotal = wishlist.filter((w) => !owned.has(w.id)).reduce((s, i) => s + (i.price ?? 0), 0);
  const topPick = sort === 'match' && !onlyWish && !q ? shown[0] : undefined;

  return (
    <div>
      <section className="shop-hero">
        <div>
          <h2>Shop smarter</h2>
          <p>Every piece is ranked by how well it works with the clothes you already own. Tap one to see the outfits it unlocks.</p>
        </div>
        <button className="btn primary" onClick={onAddFind}>
          + Add a find from any store
        </button>
      </section>

      <div className="toolbar">
        <div className="chips">
          <button className={`chip ${category === 'all' ? 'on' : ''}`} onClick={() => setCategory('all')}>
            All
          </button>
          {CATEGORIES.map((c) => (
            <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
              {CATEGORY_LABEL[c]}
            </button>
          ))}
          <button className={`chip heart ${onlyWish ? 'on' : ''}`} onClick={() => setOnlyWish(!onlyWish)}>
            ♥ Wishlist {wished.size ? `${[...wished].filter((id) => !owned.has(id)).length}` : ''}
            {onlyWish && wishTotal ? ` · $${wishTotal}` : ''}
          </button>
        </div>
        <input className="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="match">Best for my wardrobe</option>
          <option value="low">Price: low to high</option>
          <option value="high">Price: high to low</option>
        </select>
      </div>

      {shown.length === 0 && <p className="empty">Nothing here yet.</p>}
      <div className="item-grid shop">
        {shown.map((i) => {
          const s = stats.get(i.id)!;
          return (
            <div key={i.id} className={`item-card shop-card ${i === topPick ? 'top-pick' : ''}`}>
              <button className="card-hit" onClick={() => onOpen(i)} aria-label={`Open ${i.name}`} />
              {i === topPick && <span className="ribbon">Top pick for you</span>}
              <button
                className={`heart-btn ${wished.has(i.id) ? 'on' : ''}`}
                onClick={() => onToggleWish(i)}
                aria-label={wished.has(i.id) ? 'Remove from wishlist' : 'Add to wishlist'}
              >
                {wished.has(i.id) ? '♥' : '♡'}
              </button>
              <ItemArt item={i} />
              <span className="name">{i.name}</span>
              <span className="sub">
                {i.store}
                {i.price != null && <b> · ${i.price}</b>}
              </span>
              <span className={`match ${!s.outfits ? 'lo' : s.rel >= 0.8 ? 'hi' : s.rel >= 0.45 ? 'mid' : 'lo'}`}>
                {s.outfits ? `+${s.outfits} outfits · ${s.partners} pieces` : 'Hard to style yet'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
