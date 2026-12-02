import { useMemo } from 'react';
import type { Category, Item } from '../types';
import { CATEGORIES, CATEGORY_LABEL } from '../types';
import { colorName } from '../lib/colors';
import { total } from '../lib/money';
import { ItemArt } from './GarmentArt';

interface Props {
  wardrobe: Item[];
  onOpen: (item: Item) => void;
}

const DAY = 24 * 3600 * 1000;

/** Numbers about the wardrobe: color mix, category balance, value and wear. */
export function WardrobeStats({ wardrobe, onOpen }: Props) {
  const s = useMemo(() => {
    const colors = new Map<string, { hex: string; n: number }>();
    for (const i of wardrobe) {
      const k = colorName(i.color);
      const e = colors.get(k) ?? { hex: i.color, n: 0 };
      e.n++;
      colors.set(k, e);
    }
    const colorList = [...colors.entries()].map(([name, e]) => ({ name, ...e })).sort((a, b) => b.n - a.n);
    const cats = CATEGORIES.map((c) => ({ c, n: wardrobe.filter((i) => i.category === c).length })).filter((x) => x.n > 0);
    const maxCat = Math.max(1, ...cats.map((x) => x.n));
    const priced = wardrobe.filter((i) => i.price != null);
    const wornMonth = wardrobe.filter((i) => i.lastWorn && Date.now() - i.lastWorn < 30 * DAY).length;
    const cpw = wardrobe.filter((i) => i.price != null && (i.worn ?? 0) > 0);
    const avgCpw = cpw.length ? cpw.reduce((a, i) => a + i.price! / i.worn!, 0) / cpw.length : null;
    const most = [...wardrobe].filter((i) => (i.worn ?? 0) > 0).sort((a, b) => (b.worn ?? 0) - (a.worn ?? 0)).slice(0, 3);
    const never = wardrobe.filter((i) => !i.worn);
    return { colorList, cats, maxCat, priced, wornMonth, avgCpw, avgCurrency: cpw[0]?.currency, most, never };
  }, [wardrobe]);

  const n = wardrobe.length;
  const tracking = wardrobe.some((i) => i.worn);

  return (
    <div className="stats">
      <div className="stat-tiles">
        <div className="tile">
          <b>{n}</b>
          <span>pieces</span>
        </div>
        <div className="tile">
          <b>{s.priced.length ? total(s.priced) : '—'}</b>
          <span>{s.priced.length ? `value of ${s.priced.length} priced pieces` : 'add prices to see value'}</span>
        </div>
        <div className="tile">
          <b>{tracking ? `${Math.round((s.wornMonth / n) * 100)}%` : '—'}</b>
          <span>{tracking ? 'worn in the last 30 days' : 'log outfits to track wear'}</span>
        </div>
        <div className="tile">
          <b>{s.avgCpw != null ? total([{ price: Math.round(s.avgCpw * 100) / 100, currency: s.avgCurrency } as Item]) : '—'}</b>
          <span>average cost per wear</span>
        </div>
      </div>

      <div className="stats-grid">
        <section>
          <h4>Color mix</h4>
          <div className="color-strip" role="img" aria-label={s.colorList.map((c) => `${c.name} ${c.n}`).join(', ')}>
            {s.colorList.map((c) => (
              <span key={c.name} style={{ flexGrow: c.n, background: c.hex }} tabIndex={0} data-tip={`${c.name}: ${c.n} (${Math.round((c.n / n) * 100)}%)`} />
            ))}
          </div>
          <ul className="color-legend">
            {s.colorList.map((c) => (
              <li key={c.name}>
                <i style={{ background: c.hex }} />
                {c.name}
                <span>{c.n}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h4>By category</h4>
          <div className="bars">
            {s.cats.map(({ c, n: count }) => (
              <div key={c} className="bar-row">
                <span>{CATEGORY_LABEL[c as Category]}</span>
                <span className="bar-track">
                  <span className="bar" style={{ width: `${(count / s.maxCat) * 100}%` }} />
                </span>
                <b>{count}</b>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h4>Most worn</h4>
          {s.most.length ? (
            <ol className="rank">
              {s.most.map((i) => (
                <li key={i.id}>
                  <button onClick={() => onOpen(i)}>
                    <ItemArt item={i} className="mini" />
                  </button>
                  <span>{i.name}</span>
                  <b>{i.worn}×</b>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted tiny">Log what you wear and your favourites show up here.</p>
          )}
          {tracking && s.never.length > 0 && (
            <p className="muted tiny">
              Never worn yet: {s.never.length} {s.never.length === 1 ? 'piece' : 'pieces'}.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
