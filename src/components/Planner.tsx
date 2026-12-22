import { useMemo, useState } from 'react';
import type { Item, SavedOutfit } from '../types';
import { dayKey, sortBySlot, todaysOutfit } from '../lib/outfits';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';

interface Props {
  wardrobe: Item[];
  outfits: SavedOutfit[];
  wearLog: { day: string; itemIds: string[] }[];
  plans: Record<string, string[]>;
  owned: Set<string>;
  resolve: (id: string) => Item | undefined;
  onPlan: (day: string, itemIds: string[] | null) => void;
  onWear: (ids: string[]) => void;
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  /** Day to open on (e.g. tomorrow, from the Closet's "Plan tomorrow"). */
  initialDay?: string;
}

const MONTH = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const LONG = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i))); // Monday first

const parse = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Calendar of what you wore and what you plan to wear, plus your saved looks. */
export function Planner(p: Props) {
  const today = dayKey();
  const [month, setMonth] = useState(() => {
    const d = p.initialDay ? parse(p.initialDay) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(p.initialDay ?? today);
  const [choosing, setChoosing] = useState(!!p.initialDay && !p.plans[p.initialDay]?.length);
  const [idea, setIdea] = useState(0);

  const worn = useMemo(() => new Map(p.wearLog.map((e) => [e.day, e.itemIds])), [p.wearLog]);
  const cells = useMemo(() => {
    const first = (month.getDay() + 6) % 7; // Monday-first offset
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => dayKey(new Date(month.getFullYear(), month.getMonth(), i + 1)))];
  }, [month]);

  const items = (ids?: string[]) => sortBySlot((ids ?? []).map(p.resolve).filter((i): i is Item => !!i));
  const isPast = selected < today;
  const wornItems = items(worn.get(selected));
  const planItems = items(p.plans[selected]);
  // Suggestions for later days steer away from what you wore today and what's planned nearby.
  const avoid = useMemo(() => {
    const ids = new Set<string>(worn.get(today) ?? []);
    for (const [day, list] of Object.entries(p.plans)) if (day !== selected && Math.abs(parse(day).getTime() - parse(selected).getTime()) <= 3 * 864e5) list.forEach((id) => ids.add(id));
    return ids;
  }, [worn, today, p.plans, selected]);
  const suggestion = useMemo(
    () => (selected >= today ? todaysOutfit(p.wardrobe, idea, undefined, selected, selected === today ? undefined : avoid) : undefined),
    [p.wardrobe, selected, today, idea, avoid],
  );

  return (
    <div className="planner">
      <section className="calendar">
        <div className="cal-head">
          <button className="btn ghost small icon-only" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month">
            <Icon name="arrowRight" size={16} style={{ transform: 'scaleX(-1)' }} />
          </button>
          <h3>{MONTH.format(month)}</h3>
          <button className="btn ghost small icon-only" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month">
            <Icon name="arrowRight" size={16} />
          </button>
        </div>
        <div className="cal-grid">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="cal-wd">
              {w}
            </span>
          ))}
          {cells.map((k, i) => {
            if (!k) return <span key={`e${i}`} />;
            const w = items(worn.get(k));
            const pl = items(p.plans[k]);
            const show = w.length ? w : pl;
            return (
              <button
                key={k}
                className={`cal-day ${k === selected ? 'on' : ''} ${k === today ? 'is-today' : ''} ${w.length ? 'worn' : pl.length ? 'planned' : ''}`}
                onClick={() => (setSelected(k), setChoosing(false), setIdea(0))}
                aria-label={`${k === today ? 'Today, ' : ''}${LONG.format(parse(k))}${w.length ? ', outfit logged' : pl.length ? ', outfit planned' : ''}`}
                aria-current={k === today ? 'date' : undefined}
                aria-pressed={k === selected}
              >
                <span className="n">{parse(k).getDate()}</span>
                {show.length > 0 && (
                  <span className="cal-dots">
                    {show.slice(0, 3).map((it) => (
                      <i key={it.id} style={{ background: it.color }} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {(worn.size > 0 || Object.values(p.plans).some((l) => l.length > 0)) && (
          <p className="cal-key">
            <i className="k worn" /> Worn <i className="k planned" /> Planned
          </p>
        )}
      </section>

      <section className="day-panel">
        <h3>{selected === today ? 'Today' : LONG.format(parse(selected))}</h3>
        {selected === today && <p className="muted tiny">{LONG.format(parse(selected))}</p>}
        {wornItems.length > 0 && (
          <>
            <p className="muted tiny">You wore</p>
            <div className="day-pieces big">
              {wornItems.map((i) => (
                <button key={i.id} onClick={() => p.onOpen(i)} title={i.name}>
                  <ItemArt item={i} />
                </button>
              ))}
            </div>
          </>
        )}
        {!isPast && planItems.length > 0 && (
          <>
            <p className="muted tiny">Planned</p>
            <div className="day-pieces big">
              {planItems.map((i) => (
                <button key={i.id} onClick={() => p.onOpen(i)} title={i.name}>
                  <ItemArt item={i} />
                </button>
              ))}
            </div>
            <div className="actions">
              {selected === today && !wornItems.length && (
                <button className="btn primary small" onClick={() => p.onWear(planItems.map((i) => i.id))}>
                  Wearing it today
                </button>
              )}
              <button className="btn ghost small" onClick={() => p.onTryOn(planItems)}>
                Style it
              </button>
              <button className="btn ghost small" onClick={() => setChoosing(true)}>
                Change
              </button>
              <button className="btn ghost small danger" onClick={() => p.onPlan(selected, null)}>
                Remove
              </button>
            </div>
          </>
        )}
        {isPast && !wornItems.length && <p className="muted">Nothing logged for this day.</p>}
        {!isPast && !planItems.length && !choosing && (
          <button className="btn primary" onClick={() => setChoosing(true)}>
            <Icon name="plus" size={16} /> Plan an outfit
          </button>
        )}
        {!isPast && choosing && (
          <div className="choose">
            <p className="muted tiny">Pick an outfit for this day:</p>
            {suggestion && (
              <div className="choose-row suggestion">
                <button className="choose-main" onClick={() => (p.onPlan(selected, suggestion.items.map((i) => i.id)), setChoosing(false))}>
                  <span className="choose-pieces">
                    {suggestion.items.map((i) => (
                      <ItemArt key={i.id} item={i} className="mini" />
                    ))}
                  </span>
                  <span className="choose-text">
                    <b>Suggested for you</b>
                    <small>{suggestion.items.map((i) => i.name).join(', ')}</small>
                  </span>
                </button>
                <button className="btn ghost small" onClick={() => setIdea(idea + 1)} title="Show another suggestion">
                  <Icon name="shuffle" size={15} /> Another
                </button>
              </div>
            )}
            {p.outfits.map((o) => {
              const its = items(o.itemIds);
              return (
                <div key={o.id} className="choose-row">
                  <button className="choose-main" onClick={() => (p.onPlan(selected, o.itemIds), setChoosing(false))}>
                    <span className="choose-pieces">
                      {its.map((i) => (
                        <ItemArt key={i.id} item={i} className="mini" />
                      ))}
                    </span>
                    <span className="choose-text">
                      <b>{o.name ?? 'Saved look'}</b>
                      <small>{its.map((i) => i.name).join(', ')}</small>
                    </span>
                  </button>
                </div>
              );
            })}
            {!p.outfits.length && <p className="muted tiny">Outfits you save also show up here.</p>}
            <button className="btn ghost small" onClick={() => setChoosing(false)}>
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
