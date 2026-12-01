import { useMemo, useState } from 'react';
import type { Category, Item } from '../types';
import { CATEGORIES, CATEGORY_LABEL } from '../types';
import { GOOD, generateOutfits } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';

interface Props {
  wardrobe: Item[];
  onAdd: () => void;
  onOpen: (item: Item) => void;
  onShopCategory: (c: Category) => void;
  onLoadStarter: () => void;
  onClear: () => void;
}

export function Wardrobe({ wardrobe, onAdd, onOpen, onShopCategory, onLoadStarter, onClear }: Props) {
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [q, setQ] = useState('');

  const insights = useMemo(() => {
    const all = generateOutfits(wardrobe, { includeAccessories: false, diverse: false, limit: Infinity });
    const good = all.filter((o) => o.score >= GOOD);
    const uses = new Map<string, number>();
    for (const o of good) for (const i of o.items) uses.set(i.id, (uses.get(i.id) ?? 0) + 1);
    const ranked = [...wardrobe].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
    const count = (c: Category) => wardrobe.filter((i) => i.category === c).length;
    const gaps: { c: Category; text: string }[] = [];
    if (!count('top') && !count('dress')) gaps.push({ c: 'top', text: 'No tops yet — everything starts here.' });
    if (!count('bottom') && !count('dress')) gaps.push({ c: 'bottom', text: 'Add bottoms to start making outfits.' });
    if (!count('shoes')) gaps.push({ c: 'shoes', text: 'No shoes yet — outfits feel unfinished.' });
    if (!count('outerwear')) gaps.push({ c: 'outerwear', text: 'A jacket or coat would unlock cold-weather looks.' });
    if (count('top') && count('bottom') && count('top') > count('bottom') * 2.5)
      gaps.push({ c: 'bottom', text: 'Lots of tops, few bottoms — one more pair multiplies your outfits.' });
    if (count('bottom') && count('top') && count('bottom') > count('top') * 2)
      gaps.push({ c: 'top', text: 'More bottoms than tops — a versatile top goes a long way.' });
    const unused = wardrobe.filter((i) => i.category !== 'accessory' && !uses.get(i.id));
    return { outfits: good.length, mvp: ranked[0] && uses.get(ranked[0].id) ? ranked[0] : undefined, mvpUses: ranked[0] ? uses.get(ranked[0].id) ?? 0 : 0, gaps, unused };
  }, [wardrobe]);

  const shown = wardrobe.filter(
    (i) => (filter === 'all' || i.category === filter) && (!q || `${i.name} ${i.brand ?? ''}`.toLowerCase().includes(q.toLowerCase())),
  );

  if (!wardrobe.length) {
    return (
      <div className="empty-state">
        <h2>Your wardrobe is empty</h2>
        <p>Add the clothes you own — snap a photo or pick a type and color. Then Opium builds outfits from them and tells you which new pieces are worth buying.</p>
        <div className="actions center">
          <button className="btn primary" onClick={onAdd}>
            + Add your first piece
          </button>
          <button className="btn ghost" onClick={onLoadStarter}>
            Load a sample wardrobe
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="insights">
        <div className="insight big">
          <b>{wardrobe.length}</b>
          <span>pieces</span>
        </div>
        <div className="insight big">
          <b>{insights.outfits.toLocaleString()}</b>
          <span>great outfit combos</span>
        </div>
        {insights.mvp && (
          <button className="insight mvp" onClick={() => onOpen(insights.mvp!)}>
            <ItemArt item={insights.mvp} className="mini" />
            <span>
              <small>Most versatile</small>
              {insights.mvp.name}
              <small>in {insights.mvpUses} combos</small>
            </span>
          </button>
        )}
        {insights.gaps.slice(0, 2).map((g) => (
          <button key={g.text} className="insight gap" onClick={() => onShopCategory(g.c)}>
            <small>Wardrobe gap</small>
            {g.text}
            <small className="link">Shop {CATEGORY_LABEL[g.c].toLowerCase()} →</small>
          </button>
        ))}
      </section>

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
        </div>
        <input className="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary" onClick={onAdd}>
          + Add item
        </button>
      </div>

      <div className="item-grid">
        {shown.map((i) => (
          <button key={i.id} className="item-card" onClick={() => onOpen(i)}>
            <ItemArt item={i} />
            <span className="name">{i.name}</span>
            <span className="sub">{i.brand ?? CATEGORY_LABEL[i.category]}</span>
            {insights.unused.includes(i) && <span className="flag">No matches yet</span>}
          </button>
        ))}
      </div>
      <p className="footer-note">
        Saved in this browser only.{' '}
        <button className="link" onClick={() => confirm('Remove every item, wishlist entry and saved outfit?') && onClear()}>
          Clear everything
        </button>
      </p>
    </div>
  );
}
