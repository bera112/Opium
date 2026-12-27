import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item, SavedOutfit } from '../types';
import { dayKey, hasChoice, sortBySlot, todaysOutfit } from '../lib/outfits';
import { weekOf } from '../lib/ahead';
import { firstDayOfWeek } from '../lib/week';
import { OutfitCard } from './OutfitCard';
import { reducedMotion } from '../lib/motion';
import { dressFor, inShort, type Forecast } from '../lib/weather';
import { Icon } from './Icon';
import { ItemArt } from './GarmentArt';
import { More } from './More';
import { onRails, StoredArt } from './Rails';
import { OutfitBoard } from './OutfitBoard';

interface Props {
  wardrobe: Item[];
  outfits: SavedOutfit[];
  wearLog: { day: string; itemIds: string[] }[];
  plans: Record<string, string[]>;
  owned: Set<string>;
  resolve: (id: string) => Item | undefined;
  onPlan: (day: string, itemIds: string[] | null) => void;
  onPlanAll: (days: { day: string; itemIds: string[] }[]) => void;
  onWear: (ids: string[]) => void;
  /** What was worn on a day that has passed. */
  onLog: (day: string, ids: string[]) => void;
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  /** Day to open on (e.g. tomorrow, from the Closet's "Plan tomorrow"). */
  initialDay?: string;
  /** The coming week's weather, when a city is set. */
  forecast?: Forecast;
}

const MONTH = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const LONG = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const LETTER = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const FIRST_DAY = firstDayOfWeek();
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(2024, 0, FIRST_DAY + i)));

const parse = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const wearFor = (w: Forecast[string]) => {
  const { season, needsLayer, wet } = dressFor(w);
  return { season, needsLayer, wet };
};

/** One day's look at a time, with the days around it in a strip. The whole month is a tap away. */
export function Planner(p: Props) {
  const today = dayKey();
  const [month, setMonth] = useState(() => {
    const d = p.initialDay ? parse(p.initialDay) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(p.initialDay ?? today);
  const [choosing, setChoosing] = useState(false);
  /** Pieces ticked while filling in what was worn. */
  const [wore, setWore] = useState<Item[] | null>(null);
  const [whole, setWhole] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const [idea, setIdea] = useState(0);

  const worn = useMemo(() => new Map(p.wearLog.map((e) => [e.day, e.itemIds])), [p.wearLog]);
  const cells = useMemo(() => {
    const first = (month.getDay() - FIRST_DAY + 7) % 7;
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
  const sky = p.forecast?.[selected];
  const suggestion = useMemo(
    () => (selected >= today ? todaysOutfit(p.wardrobe, idea, sky && wearFor(sky), selected, selected === today ? undefined : avoid) : undefined),
    [p.wardrobe, selected, today, idea, avoid, sky],
  );

  // Two weeks back, four ahead, or around whichever day was picked in the month.
  const days = useMemo(() => {
    const from = parse(selected < dayKey(shift(parse(today), -14)) || selected > dayKey(shift(parse(today), 27)) ? selected : today);
    return Array.from({ length: 42 }, (_, i) => dayKey(shift(from, i - 14)));
  }, [today, selected]);
  const seen = useRef(false);
  useEffect(() => {
    const el = strip.current;
    const on = el?.querySelector<HTMLElement>('.on');
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.clientWidth) / 2, behavior: seen.current && !reducedMotion() ? 'smooth' : 'auto' });
    seen.current = true;
  }, [selected, whole]);

  const choose = (day: string) => {
    setSelected(day);
    setChoosing(false);
    setWore(null);
    setIdea(0);
  };
  const about = (k: string) => {
    const w = items(worn.get(k));
    const pl = items(p.plans[k]);
    const on = w.length ? w : pl;
    // The piece you'd remember the day by.
    const face = on.find((i) => i.category === 'dress') ?? on.find((i) => i.category === 'top') ?? on[0];
    return { face, colors: on.slice(0, 3), planned: !w.length && pl.length > 0, label: `${k === today ? 'Today, ' : ''}${LONG.format(parse(k))}${w.length ? ', outfit logged' : pl.length ? ', outfit planned' : ''}` };
  };
  const look = wornItems.length ? wornItems : planItems.length ? planItems : !isPast ? (suggestion?.items ?? []) : [];
  const status = wornItems.length ? 'You wore this' : planItems.length ? (isPast ? 'Did you wear this?' : sky ? `Planned for ${inShort(sky)}` : 'Planned') : sky ? inShort(sky) : 'An idea';
  const isIdea = !wornItems.length && !isPast && !planItems.length;

  /** The next seven days that have nothing planned, mixed so pieces repeat as little as they can. */
  const open = Array.from({ length: 7 }, (_, i) => dayKey(shift(parse(today), i + 1))).filter((d) => !items(p.plans[d]).length);
  const fill = () => {
    const near = [...(worn.get(today) ?? []), ...Object.entries(p.plans).flatMap(([k, ids]) => (k >= today && k <= dayKey(shift(parse(today), 7)) ? ids : []))];
    p.onPlanAll(weekOf(p.wardrobe, undefined, 0, open.length, undefined, near).map((o, n) => ({ day: open[n], itemIds: o.items.map((i) => i.id) })));
  };

  const start = () => setWore(wornItems);
  // One bottom, one dress and one pair of shoes at a time; tops and extras can be layered.
  const tick = (i: Item) => setWore((w) => (!w ? w : w.some((x) => x.id === i.id) ? w.filter((x) => x.id !== i.id) : [...w.filter((x) => x.category !== i.category || !['bottom', 'dress', 'shoes'].includes(i.category)), i]));

  return (
    <div className="planner">
      <div className="day-head">
        <h2>{selected === today ? 'Today' : LONG.format(parse(selected))}</h2>
        <button className="icon-btn" aria-expanded={whole} onClick={() => (setWhole(!whole), setMonth(new Date(parse(selected).getFullYear(), parse(selected).getMonth(), 1)))} aria-label={whole ? 'Back to the week' : 'See the whole month'} title={whole ? 'Week' : 'Month'}>
          <Icon name={whole ? 'close' : 'calendar'} size={19} />
        </button>
      </div>

      {whole ? (
        <section className="calendar">
          <div className="cal-head">
            <button className="icon-btn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month">
              <Icon name="arrowLeft" size={17} />
            </button>
            <h3>{MONTH.format(month)}</h3>
            <button className="icon-btn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month">
              <Icon name="arrowRight" size={17} />
            </button>
          </div>
          <div className="cal-grid">
            {WEEKDAYS.map((w, i) => (
              <span key={i} className="cal-wd">
                {w}
              </span>
            ))}
            {cells.map((k, i) => (k ? <Day key={k} k={k} {...about(k)} on={k === selected} today={k === today} onPick={() => (choose(k), setWhole(false))} /> : <span key={`e${i}`} />))}
          </div>
        </section>
      ) : (
        <div className="week" ref={strip} data-noswipe role="group" aria-label="Day">
          {days.map((k) => (
            <Day key={k} k={k} {...about(k)} letter on={k === selected} today={k === today} onPick={() => choose(k)} />
          ))}
        </div>
      )}

      {!whole && !choosing && !wore && (
        <section className="day-look">
          {look.length > 0 ? (
            <OutfitBoard stage cheer={!isIdea && !isPast} items={look} owned={p.owned} onPiece={p.onOpen} onNext={isIdea ? (step) => setIdea(Math.max(0, idea + step)) : undefined} />
          ) : (
            <div className="day-none">
              <p>{isPast ? 'What did you wear?' : 'Add a few more clothes and ideas appear here.'}</p>
              {isPast && p.wardrobe.length > 0 && (
                <button className="btn primary" onClick={start}>
                  Pick the pieces
                </button>
              )}
            </div>
          )}
          {look.length > 0 && (
            <div className="look-foot">
              <span>{status}</span>
              {isIdea && hasChoice(p.wardrobe) && (
                <button className="icon-btn" onClick={() => setIdea(idea + 1)} aria-label="Show another idea" title="Another">
                  <Icon name="shuffle" size={18} />
                </button>
              )}
              {isIdea ? (
                <button className="btn primary" onClick={() => p.onPlan(selected, look.map((i) => i.id))}>
                  Plan this
                </button>
              ) : (
                selected === today && !wornItems.length && (
                  <button className="btn primary" onClick={() => p.onWear(look.map((i) => i.id))}>
                    Wear this
                  </button>
                )
              )}
              {isPast && !wornItems.length && (
                <button className="btn primary" onClick={() => p.onLog(selected, look.map((i) => i.id))}>
                  Yes
                </button>
              )}
              <More
                label="More for this day"
                items={[
                  { label: 'Style it', icon: 'person', run: () => p.onTryOn(look) },
                  ...(selected <= today ? [{ label: wornItems.length ? 'Change what I wore' : 'I wore something else', icon: 'edit' as const, run: start }] : []),
                  ...(isIdea && selected === today ? [{ label: 'Wearing this today', icon: 'check' as const, run: () => p.onWear(look.map((i) => i.id)) }] : []),
                  ...(isIdea && open.length > 1 ? [{ label: open.length === 7 ? 'Plan the whole week' : `Plan the other ${open.length} days`, icon: 'calendar' as const, run: fill }] : []),
                  ...(!isPast && p.outfits.length ? [{ label: 'Use a saved look', icon: 'heart' as const, run: () => setChoosing(true) }] : []),
                  ...(!isPast && planItems.length && !wornItems.length ? [{ label: 'Remove the plan', icon: 'trash' as const, run: () => p.onPlan(selected, null) }] : []),
                ]}
              />
            </div>
          )}
        </section>
      )}

      {!whole && wore && (
        <section className="wore">
          <div className="look-foot">
            <span>Tap what you wore</span>
            <button className="inline-link" onClick={() => setWore(null)}>
              Cancel
            </button>
          </div>
          <div className="item-grid stage pack-rail">
            {onRails([...p.wardrobe, ...wore.filter((i) => !p.wardrobe.some((w) => w.id === i.id))], 3, (i) => {
              const on = wore.some((x) => x.id === i.id);
              return (
                <button key={i.id} className={`item-card bare ${on ? 'ticked' : ''}`} role="checkbox" aria-checked={on} aria-label={i.name} title={i.name} onClick={() => tick(i)}>
                  <StoredArt item={i} />
                  <span className="in-bag" aria-hidden="true">
                    <Icon name="check" size={15} />
                  </span>
                </button>
              );
            })}
          </div>
          <button
            className="btn primary wore-save"
            disabled={!wore.length && !wornItems.length}
            onClick={() => {
              p.onLog(selected, sortBySlot(wore).map((i) => i.id));
              setWore(null);
              window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
            }}
          >
            {wore.length ? `Save ${wore.length} ${wore.length === 1 ? 'piece' : 'pieces'}` : 'Save'}
          </button>
        </section>
      )}

      {!whole && choosing && (
        <section className="choose">
          <div className="look-foot">
            <span>Pick a saved look</span>
            <button className="inline-link" onClick={() => setChoosing(false)}>
              Cancel
            </button>
          </div>
          <div className="outfit-grid compact">
            {p.outfits.map((o) => (
              <OutfitCard key={o.id} items={items(o.itemIds)} owned={p.owned} title={<span>{o.name ?? 'Saved look'}</span>} onLook={() => (p.onPlan(selected, o.itemIds), setChoosing(false))} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

const shift = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function Day({ k, face, colors, planned, label, letter, on, today, onPick }: { k: string; face?: Item; colors: Item[]; planned: boolean; label: string; letter?: boolean; on: boolean; today: boolean; onPick: () => void }) {
  return (
    <button className={`cal-day ${on ? 'on' : ''} ${today ? 'is-today' : ''} ${planned ? 'planned' : ''}`} onClick={onPick} aria-label={label} aria-current={today ? 'date' : undefined} aria-pressed={on}>
      {letter && <small>{LETTER.format(parse(k))}</small>}
      <span className="n">{parse(k).getDate()}</span>
      {letter ? (
        <span className="cal-dots">
          {colors.map((it) => (
            <i key={it.id} style={{ background: it.color }} />
          ))}
        </span>
      ) : (
        <span className="cal-face" aria-hidden="true">
          {face && <ItemArt item={face} />}
        </span>
      )}
    </button>
  );
}
