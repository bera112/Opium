import { useMemo, useState } from 'react';
import type { Category, Item, Season, Style } from '../types';
import { SEASONS, STYLES } from '../types';
import { dayKey, plural } from '../lib/outfits';
import { planTrip } from '../lib/pack';
import { DEFAULT_PACK, type PackState } from '../lib/store';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';
import { onRails, StoredArt } from './Rails';
import { OrbStage } from './OrbStage';
import { More } from './More';

interface Props {
  wardrobe: Item[];
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  /** Saved trip settings and checklist, so nothing resets when you leave the tab. */
  state?: PackState;
  onChange: (patch: Partial<PackState>) => void;
  /** Put the trip's days into the Planner, starting on `start`. */
  onPlan: (start: string, days: string[][]) => void;
  /** Days that already have an outfit planned, so a trip never replaces them silently. */
  plans?: Record<string, string[]>;
}

const LONG = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const addDays = (k: string, n: number) => {
  const [y, m, d] = k.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
};

const ORDER: Category[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];

export function PackPlanner({ wardrobe, onOpen, onTryOn, state, onChange, onPlan, plans = {} }: Props) {
  const { days, occasions, season, light } = { ...DEFAULT_PACK, ...state };
  const packed = useMemo(() => new Set(state?.packed ?? []), [state?.packed]);
  const [copied, setCopied] = useState(false);
  // Start on the first day from tomorrow with a free run of days, so nothing gets replaced.
  const [start, setStart] = useState(() => {
    for (let n = 1; n < 60; n++) {
      const k = addDays(dayKey(), n);
      if (Array.from({ length: days }, (_, d) => addDays(k, d)).every((x) => !plans[x]?.length)) return k;
    }
    return addDays(dayKey(), 1);
  });
  const [planning, setPlanning] = useState(false);
  const [editing, setEditing] = useState(false);

  const SHORT = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const skip = state?.skip;
  const plan = useMemo(() => {
    const o = { days, occasions, season, light };
    return (skip?.length ? planTrip(wardrobe.filter((i) => !skip.includes(i.id)), o) : null) ?? planTrip(wardrobe, o);
  }, [wardrobe, days, occasions, season, light, skip]);

  const inBag = plan?.pieces.filter((i) => packed.has(i.id)).length ?? 0;
  const clashes = plan ? plan.days.map((_, n) => addDays(start, n)).filter((k) => plans[k]?.length) : [];
  // Three pieces make one outfit: say so once, not five times.
  const same = !planning && !!plan && plan.days.length > 1 && new Set(plan.days.map((d) => d.items.map((i) => i.id).sort().join())).size === 1;
  const toggle = (s: Style) => onChange({ occasions: occasions.includes(s) ? occasions.filter((x) => x !== s) : [...occasions, s] });
  const byCat = (c: Category) => plan?.pieces.filter((i) => i.category === c) ?? [];

  async function copyList() {
    if (!plan) return;
    const text = [
      `Packing list for ${plural(days, 'day')}`,
      ...ORDER.flatMap((c) => byCat(c).map((i) => `${packed.has(i.id) ? '[x]' : '[ ]'} ${i.name}`)),
      '',
      ...plan.days.map((d, n) => `Day ${n + 1}${d.occasion !== 'any' ? ` (${d.occasion})` : ''}: ${d.items.map((i) => i.name).join(', ')}`),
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
      <button className="pack-trip" aria-expanded={editing} onClick={() => setEditing(!editing)}>
        <span>
          <b>{plural(days, 'day')}</b>
          {[occasions.join(', ') || 'any occasion', season === 'any' ? 'any weather' : season, light && 'carry\u2011on', !!skip?.length && `${skip.length} left out`].filter(Boolean).join(' · ')}
        </span>
        <span className="inline-link">{editing ? 'Done' : 'Change'}</span>
      </button>
      {editing && (
      <section className="pack-controls">
        <div className="days" role="group" aria-label="Trip length">
          <span>Days</span>
          <button type="button" className="btn ghost small icon-only" onClick={() => onChange({ days: Math.max(1, days - 1) })} aria-label="Fewer days">
            −
          </button>
          <b aria-live="polite">{days}</b>
          <button type="button" className="btn ghost small icon-only" onClick={() => onChange({ days: Math.min(14, days + 1) })} aria-label="More days">
            <Icon name="plus" size={14} />
          </button>
        </div>
        <div className="chips" role="group" aria-label="Occasions on the trip">
          {STYLES.map((s) => (
            <button key={s} className={`chip ${occasions.includes(s) ? 'on' : ''}`} aria-pressed={occasions.includes(s)} onClick={() => toggle(s)}>
              {s}
            </button>
          ))}
        </div>
        <select value={season} onChange={(e) => onChange({ season: e.target.value as Season | 'any' })} aria-label="Weather at your destination">
          {(['any', ...SEASONS] as const).map((s) => (
            <option key={s} value={s}>
              {s === 'any' ? 'Any weather' : s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <label className="switch">
          <input type="checkbox" checked={light} onChange={(e) => onChange({ light: e.target.checked })} />
          <span />
          Carry-on only
        </label>
        <p className="muted tiny pack-note">
          {light ? 'Carry-on: up to 2 pairs of shoes and 1 jacket or coat; pieces get re-worn.' : 'Checked bag: more pieces, so you repeat outfits less.'}
          {occasions.length > 1 && ` Days take turns: ${occasions.join(', ')}.`}
        </p>
      </section>
      )}

      {!plan ? (
        <div className="empty-state small">
          <OrbStage />
          <h2>Nothing to pack yet</h2>
          <p>There aren’t enough pieces for these occasions and this season. Try another occasion or “Any weather”.</p>
        </div>
      ) : (
        <div className="pack-grid">
          <section className="pack-list">
            <div className="pack-sum">
              <b>{plural(plan.pieces.length, 'piece')}</b>
              <span className="packed-count">{copied ? 'List copied' : !inBag ? 'Tap to pack' : inBag === plan.pieces.length ? 'All packed' : `${inBag} packed`}</span>
              <More
                label="More for this trip"
                items={[
                  { label: 'Put it in my planner', icon: 'calendar', run: () => setPlanning(true) },
                  { label: 'Copy the list', icon: 'share', run: () => void copyList() },
                  { label: 'Unpack everything', icon: 'undo', run: () => onChange({ packed: [] }), disabled: !packed.size },
                  ...(skip?.length ? [{ label: 'Use what I left out', icon: 'plus' as const, run: () => onChange({ skip: [] }) }] : []),
                ]}
              />
            </div>
            <div className="item-grid stage pack-rail">
              {onRails(ORDER.flatMap(byCat), 3, (i) => {
                const done = packed.has(i.id);
                return (
                  <button key={i.id} className={`item-card bare ${done ? 'packed' : ''}`} role="checkbox" aria-checked={done} aria-label={i.name} title={i.name} onClick={() => onChange({ packed: done ? [...packed].filter((x) => x !== i.id) : [...packed, i.id] })}>
                    <StoredArt item={i} />
                    <span className="in-bag" aria-hidden="true">
                      <Icon name="check" size={18} />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="pack-days">
              {planning ? (
            <div className="pack-plan">
                <form
                  className="pack-plan-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onPlan(start, plan.days.map((d) => d.items.map((i) => i.id)));
                    setPlanning(false);
                  }}
                >
                  <label>
                    First day
                    <input type="date" value={start} min={dayKey()} onChange={(e) => setStart(e.target.value || start)} />
                  </label>
                  {clashes.length > 0 && (
                    <p className="pack-clash" role="alert">
                      Replaces what you planned for {clashes.map((k) => SHORT.format(new Date(k + 'T12:00'))).join(', ')}.
                    </p>
                  )}
                  <button className="btn primary small">
                    {clashes.length ? 'Replace and add' : `Add ${plural(plan.days.length, 'day')} to Planner`}
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => setPlanning(false)}>
                    Cancel
                  </button>
                </form>
            </div>
              ) : null}
            {(same ? plan.days.slice(0, 1) : plan.days).map((d, n) => (
              <div key={n} className="pack-day">
                <span className="day-n">
                  {same ? 'Every day' : `Day ${n + 1}`}
                  <small>{planning ? LONG.format(new Date(addDays(start, n) + 'T12:00')) : d.occasion !== 'any' && occasions.length > 1 ? d.occasion : ''}</small>
                </span>
                <div className="day-pieces">
                  {d.items.map((i) => (
                    <button key={i.id} onClick={() => onOpen(i)} title={i.name} aria-label={i.name}>
                      <ItemArt item={i} className="mini" />
                    </button>
                  ))}
                </div>
                <button className="icon-btn" onClick={() => onTryOn(d.items)} aria-label={`Style day ${n + 1}`} title="Style it">
                  <Icon name="person" size={17} />
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
