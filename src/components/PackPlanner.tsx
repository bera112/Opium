import { useMemo, useState } from 'react';
import type { Category, Item, Season, Style } from '../types';
import { CATEGORY_LABEL, SEASONS, STYLES } from '../types';
import { currentSeason } from '../lib/outfits';
import { planTrip } from '../lib/pack';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';

interface Props {
  wardrobe: Item[];
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
}

const ORDER: Category[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];

export function PackPlanner({ wardrobe, onOpen, onTryOn }: Props) {
  const [days, setDays] = useState(5);
  const [occasions, setOccasions] = useState<Style[]>(['casual']);
  const [season, setSeason] = useState<Season | 'any'>(currentSeason());
  const [light, setLight] = useState(true);
  const [packed, setPacked] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  const plan = useMemo(
    () => planTrip(wardrobe, { days, occasions, season, maxPieces: light ? 9 : 16 }),
    [wardrobe, days, occasions, season, light],
  );

  const toggle = (s: Style) => setOccasions(occasions.includes(s) ? occasions.filter((x) => x !== s) : [...occasions, s]);
  const byCat = (c: Category) => plan?.pieces.filter((i) => i.category === c) ?? [];

  async function copyList() {
    if (!plan) return;
    const text = [
      `Packing list for ${days} days`,
      ...ORDER.flatMap((c) => byCat(c).map((i) => `- ${i.name}`)),
      '',
      ...plan.days.map((d, n) => `Day ${n + 1}: ${d.items.map((i) => i.name).join(', ')}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard refused */
    }
  }

  return (
    <div className="pack">
      <section className="pack-controls">
        <label className="days">
          <span>Days</span>
          <button type="button" className="btn ghost small icon-only" onClick={() => setDays(Math.max(1, days - 1))} aria-label="Fewer days">
            −
          </button>
          <b>{days}</b>
          <button type="button" className="btn ghost small icon-only" onClick={() => setDays(Math.min(14, days + 1))} aria-label="More days">
            <Icon name="plus" size={14} />
          </button>
        </label>
        <div className="chips">
          {STYLES.map((s) => (
            <button key={s} className={`chip ${occasions.includes(s) ? 'on' : ''}`} onClick={() => toggle(s)}>
              {s}
            </button>
          ))}
        </div>
        <select value={season} onChange={(e) => setSeason(e.target.value as Season | 'any')} aria-label="Season">
          {(['any', ...SEASONS] as const).map((s) => (
            <option key={s} value={s}>
              {s === 'any' ? 'Any weather' : s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <label className="switch">
          <input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} />
          <span />
          Carry-on only
        </label>
      </section>

      {!plan ? (
        <div className="empty-state small">
          <h2>Nothing to pack yet</h2>
          <p>There aren’t enough pieces for these occasions and this season. Try another occasion or “Any weather”.</p>
        </div>
      ) : (
        <div className="pack-grid">
          <section className="pack-list">
            <div className="pack-sum">
              <b>{plan.pieces.length} pieces</b>
              <span>
                {plan.combos} outfit{plan.combos === 1 ? '' : 's'} for {days} day{days === 1 ? '' : 's'}
                {plan.combos < days ? ' (some repeat)' : ''}
              </span>
            </div>
            {ORDER.map((c) =>
              byCat(c).length ? (
                <div key={c} className="pack-cat">
                  <h4>{CATEGORY_LABEL[c]}</h4>
                  {byCat(c).map((i) => (
                    <label key={i.id} className={`pack-item ${packed.has(i.id) ? 'done' : ''}`}>
                      <input
                        type="checkbox"
                        checked={packed.has(i.id)}
                        onChange={() => {
                          const n = new Set(packed);
                          if (n.has(i.id)) n.delete(i.id);
                          else n.add(i.id);
                          setPacked(n);
                        }}
                      />
                      <ItemArt item={i} className="mini" />
                      <span>{i.name}</span>
                    </label>
                  ))}
                </div>
              ) : null,
            )}
            <button className="btn ghost small" onClick={copyList}>
              {copied ? (
                <>
                  <Icon name="check" size={14} /> Copied
                </>
              ) : (
                'Copy list'
              )}
            </button>
          </section>

          <section className="pack-days">
            {plan.days.map((d, n) => (
              <div key={n} className="pack-day">
                <span className="day-n">Day {n + 1}</span>
                <div className="day-pieces">
                  {d.items.map((i) => (
                    <button key={i.id} onClick={() => onOpen(i)} title={i.name}>
                      <ItemArt item={i} className="mini" />
                    </button>
                  ))}
                </div>
                <button className="btn ghost small" onClick={() => onTryOn(d.items)}>
                  Try on
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
