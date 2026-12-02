import { useMemo, useState } from 'react';
import type { Category, Item } from '../types';
import { CATEGORIES, CATEGORY_LABEL } from '../types';
import { GOOD, generateOutfits } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';
import { Icon } from '../components/Icon';
import { PageHead } from '../components/PageHead';
import type { CloudStatus } from '../lib/cloud';

interface Props {
  wardrobe: Item[];
  onAdd: () => void;
  onOpen: (item: Item) => void;
  onShopCategory: (c: Category) => void;
  onLoadStarter: () => void;
  onClear: () => void;
  cloud?: CloudStatus;
}

export function Wardrobe({ wardrobe, onAdd, onOpen, onShopCategory, onLoadStarter, onClear, cloud = 'off' }: Props) {
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [q, setQ] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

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
    return { outfits: good.length, mvp: ranked[0] && uses.get(ranked[0].id) ? ranked[0] : undefined, mvpUses: ranked[0] ? uses.get(ranked[0].id) ?? 0 : 0, gaps, unused };
  }, [wardrobe]);

  const shown = wardrobe.filter(
    (i) => (filter === 'all' || i.category === filter) && (!q || `${i.name} ${i.brand ?? ''}`.toLowerCase().includes(q.toLowerCase())),
  );

  if (!wardrobe.length) {
    return (
      <div className="empty-state">
        <h2>Your wardrobe is empty</h2>
        <p>Add the clothes you own. Snap a photo or pick a type and color, and Opium builds outfits from them and tells you which new pieces are worth buying.</p>
        <div className="actions center">
          <button className="btn primary" onClick={onAdd}>
            <Icon name="plus" size={16} /> Add your first piece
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
      <PageHead
        title="Wardrobe"
        sub={
          <>
            {wardrobe.length} pieces that make <b>{insights.outfits.toLocaleString()}</b> great outfits
          </>
        }
      >
        <button className="btn primary" onClick={onAdd}>
          <Icon name="plus" size={16} /> Add item
        </button>
      </PageHead>

      {(insights.mvp || insights.gaps.length > 0) && (
        <section className="insights">
          {insights.mvp && (
            <button className="insight mvp" onClick={() => onOpen(insights.mvp!)}>
              <ItemArt item={insights.mvp} className="mini" />
              <span>
                <b>{insights.mvp.name}</b> is your most versatile piece, in {insights.mvpUses} combos.
              </span>
            </button>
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
            {insights.unused.includes(i) && <span className="flag">No matches yet</span>}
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
    </div>
  );
}
