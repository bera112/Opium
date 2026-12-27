import { useMemo } from 'react';
import type { Item } from '../types';
import { colorName } from '../lib/colors';
import { total } from '../lib/money';
import { onRails, StoredArt } from './Rails';

interface Props {
  wardrobe: Item[];
  onOpen: (item: Item) => void;
}

const DAY = 24 * 3600 * 1000;
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** What you really wear: one sentence, your colors, the favorites and the ones still waiting. */
export function WardrobeStats({ wardrobe, onOpen }: Props) {
  const s = useMemo(() => {
    const colors = new Map<string, { hex: string; n: number }>();
    for (const i of wardrobe) {
      const k = colorName(i.color);
      const e = colors.get(k) ?? { hex: i.color, n: 0 };
      e.n++;
      colors.set(k, e);
    }
    const worn = wardrobe.filter((i) => (i.worn ?? 0) > 0);
    const paid = worn.filter((i) => i.price != null);
    return {
      colors: [...colors.entries()].map(([name, e]) => ({ name, ...e })).sort((a, b) => b.n - a.n),
      month: wardrobe.filter((i) => i.lastWorn && Date.now() - i.lastWorn < 30 * DAY).length,
      priced: wardrobe.filter((i) => i.price != null),
      each: paid.length ? total([{ price: Math.round((paid.reduce((a, i) => a + i.price! / i.worn!, 0) / paid.length) * 100) / 100, currency: paid[0].currency } as Item]) : undefined,
      most: [...worn].sort((a, b) => b.worn! - a.worn!).slice(0, 3),
      never: worn.length ? wardrobe.filter((i) => !i.worn) : [],
    };
  }, [wardrobe]);

  const n = wardrobe.length;
  const rail = (list: Item[], under?: (i: Item) => string) => (
    <div className="item-grid stage worn-rail">
      {onRails(list, 3, (i) => (
        <button key={i.id} className="item-card bare" aria-label={under ? `${i.name}, worn ${under(i)}` : i.name} onClick={() => onOpen(i)}>
          <StoredArt item={i} />
          {under && <span className="worn-n">{under(i)}</span>}
        </button>
      ))}
    </div>
  );

  return (
    <div className="stats">
      <h3>{s.most.length ? `You wore ${s.month} of your ${n} pieces in the last month` : 'Nothing worn yet'}</h3>
      <p className="muted">
        {s.most.length
          ? s.priced.length > 1
            ? `Your clothes are worth ${total(s.priced)}${s.each ? `, or ${s.each} each time you wear a piece` : ''}.`
            : `Mostly ${s.colors.slice(0, 3).map((c) => c.name.toLowerCase()).join(', ')}.`
          : 'Tap “Wear this” on an outfit, and your favorites show up here.'}
      </p>
      <div className="color-strip" role="img" aria-label={s.colors.map((c) => `${c.name} ${c.n}`).join(', ')}>
        {s.colors.map((c) => (
          <span key={c.name} style={{ flexGrow: c.n, background: c.hex }} />
        ))}
      </div>
      {s.most.length > 0 && (
        <section>
          <h4>Worn most</h4>
          {rail(s.most, (i) => times(i.worn!))}
        </section>
      )}
      {s.never.length > 0 && (
        <section>
          <h4>{s.never.length === 1 ? 'Still waiting for its first day out' : `${s.never.length} still waiting for a first day out`}</h4>
          {rail(s.never.slice(0, 6))}
        </section>
      )}
      <h4 className="all-of-it">All of it</h4>
    </div>
  );
}
