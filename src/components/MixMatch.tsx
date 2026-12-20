import { Rolling } from './Rolling';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item, Style } from '../types';
import { currentSeason, generateOutfits, outfitKey, scoreLabel, scoreOutfit, sortBySlot } from '../lib/outfits';
import { shareOutfit } from '../lib/share';
import { tap } from '../lib/native';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';

interface Props {
  wardrobe: Item[];
  owned: Set<string>;
  savedKeys: Set<string>;
  onSave: (items: Item[], score: number, reasons: string[], occasion: Style | 'any') => void;
  onTryOn: (items: Item[]) => void;
}

type RowId = 'outer' | 'top' | 'bottom' | 'shoes' | 'acc';
const ROWS: { id: RowId; label: string; optional: boolean; match: (i: Item) => boolean }[] = [
  { id: 'outer', label: 'Jacket or coat', optional: true, match: (i) => i.category === 'outerwear' },
  { id: 'top', label: 'Top or dress', optional: false, match: (i) => i.category === 'top' || i.category === 'dress' },
  { id: 'bottom', label: 'Bottom', optional: false, match: (i) => i.category === 'bottom' },
  { id: 'shoes', label: 'Shoes', optional: false, match: (i) => i.category === 'shoes' },
  { id: 'acc', label: 'Accessory', optional: true, match: (i) => i.category === 'accessory' },
];

const NONE = '__none__';

/**
 * Mix & match: one swipeable row per layer, like flipping through a rail.
 * Swipe a row to change that piece, lock the ones you like, shuffle the rest.
 */
export function MixMatch({ wardrobe, owned, savedKeys, onSave, onTryOn }: Props) {
  const rows = useMemo(
    () =>
      ROWS.map((r) => {
        const items = wardrobe.filter(r.match);
        return { ...r, options: r.optional ? [null, ...items] : items };
      }).filter((r) => r.options.some(Boolean)),
    [wardrobe],
  );
  const [pick, setPick] = useState<Record<RowId, string>>(() => ({}) as Record<RowId, string>);
  const [locked, setLocked] = useState<Set<RowId>>(new Set());
  const [seed, setSeed] = useState(1);
  const scrollers = useRef<Partial<Record<RowId, HTMLDivElement | null>>>({});

  const chosen = (id: RowId) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return null;
    const key = pick[id];
    return row.options.find((o) => (o ? o.id : NONE) === key) ?? row.options[0] ?? null;
  };
  const top = chosen('top');
  const dress = top?.category === 'dress';
  const items = sortBySlot(
    (['outer', 'top', 'bottom', 'shoes', 'acc'] as RowId[])
      .filter((id) => !(dress && id === 'bottom'))
      .map(chosen)
      .filter((x): x is Item => !!x),
  );
  const complete = items.some((i) => i.category === 'dress' || i.category === 'top') && (dress || items.some((i) => i.category === 'bottom')) && items.some((i) => i.category === 'shoes');
  const { score, reasons } = useMemo(() => scoreOutfit(items, currentSeason()), [items.map((i) => i.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  // Center a row on its chosen piece.
  const centerOn = (id: RowId, key: string, smooth = true) => {
    const el = scrollers.current[id];
    const card = el?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    if (el && card) el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  };

  // Start on a good outfit.
  useEffect(() => {
    shuffle(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length]);

  function shuffle(initial = false) {
    const lock = (Object.keys(pick) as RowId[])
      .filter((id) => locked.has(id))
      .map(chosen)
      .filter((x): x is Item => !!x);
    const best =
      generateOutfits(wardrobe, { lock, seed: seed + 1, limit: 1, diverse: false, season: currentSeason() })[0] ??
      generateOutfits(wardrobe, { lock, seed: seed + 1, limit: 1, diverse: false })[0];
    setSeed((s) => s + 1);
    if (!best) return;
    const next = { ...pick };
    for (const r of rows) {
      if (locked.has(r.id)) continue;
      const it = best.items.find(r.match);
      next[r.id] = it ? it.id : r.optional ? NONE : (r.options[0]?.id ?? NONE);
    }
    setPick(next);
    requestAnimationFrame(() => rows.forEach((r) => centerOn(r.id, next[r.id], !initial)));
    if (!initial) void tap();
  }

  // When a row stops scrolling, pick the piece in the middle.
  const settle = (id: RowId) => {
    const el = scrollers.current[id];
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best: HTMLElement | null = null;
    let dist = Infinity;
    el.querySelectorAll<HTMLElement>('[data-key]').forEach((c) => {
      const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - mid);
      if (d < dist) {
        dist = d;
        best = c;
      }
    });
    const key = (best as HTMLElement | null)?.dataset.key;
    if (key && key !== pick[id]) {
      setPick((p) => ({ ...p, [id]: key }));
      void tap();
    }
  };
  const timers = useRef<Partial<Record<RowId, number>>>({});

  return (
    <div className="mix">
      <div className="mix-rows">
        {rows.map((r) => {
          const disabled = r.id === 'bottom' && dress;
          return (
            <div key={r.id} className={`mix-row ${disabled ? 'off' : ''}`}>
              <div className="mix-label">
                <span>{disabled ? 'Not needed with a dress' : r.label}</span>
                <button
                  className={`lock ${locked.has(r.id) ? 'on' : ''}`}
                  onClick={() => {
                    const n = new Set(locked);
                    if (n.has(r.id)) n.delete(r.id);
                    else n.add(r.id);
                    setLocked(n);
                  }}
                  aria-pressed={locked.has(r.id)}
                  aria-label={`Keep this ${r.label.toLowerCase()} when shuffling`}
                  title="Keep this piece when you shuffle"
                >
                  {locked.has(r.id) ? (
                    <>
                      <Icon name="check" size={12} /> Kept
                    </>
                  ) : (
                    'Keep'
                  )}
                </button>
              </div>
              <div
                className="mix-scroller"
                ref={(el) => {
                  scrollers.current[r.id] = el;
                }}
                onScroll={() => {
                  window.clearTimeout(timers.current[r.id]);
                  timers.current[r.id] = window.setTimeout(() => settle(r.id), 110);
                }}
              >
                {r.options.map((o) => {
                  const key = o ? o.id : NONE;
                  const on = (pick[r.id] ?? (r.options[0] ? r.options[0].id : NONE)) === key;
                  return (
                    <button key={key} data-key={key} className={`mix-card ${on ? 'on' : ''}`} onClick={() => (setPick((p) => ({ ...p, [r.id]: key })), centerOn(r.id, key))} aria-label={o ? o.name : `No ${r.label.toLowerCase()}`} aria-pressed={on}>
                      {o ? <ItemArt item={o} /> : <span className="art none">None</span>}
                      {o && !owned.has(o.id) && <span className="strip-price">wish</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <aside className="mix-panel">
        <div className="score-row">
          <span
            className="score"
            style={{ '--p': `${Math.round((complete ? score : 0) * 100)}%` } as React.CSSProperties}
            role="img"
            aria-label={complete ? `Match score ${Math.round(score * 100)} out of 100` : 'No score yet'}
          >
            {complete ? <Rolling value={Math.round(score * 100)} /> : '–'}
          </span>
          <span className="score-text">
            <strong>{complete ? `${scoreLabel(score)} match` : 'Pick a top, bottom and shoes'}</strong>
            {complete && <small>{reasons[0]}</small>}
          </span>
        </div>
        {complete && (
          <ul className="reasons">
            {reasons.slice(0, 3).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
        <div className="actions">
          <button className="btn primary" onClick={() => shuffle()}>
            <Icon name="shuffle" size={16} /> Shuffle
          </button>
          <button className="btn ghost" disabled={!complete} onClick={() => onTryOn(items)}>
            Style it
          </button>
          <button className="btn ghost" disabled={!complete || savedKeys.has(outfitKey(items))} onClick={() => onSave(items, score, reasons, 'any')}>
            {savedKeys.has(outfitKey(items)) ? 'Saved' : 'Save'}
          </button>
          <button className="btn ghost icon-only" disabled={!complete} onClick={() => shareOutfit(items, score)} aria-label="Save as image">
            <Icon name="share" size={16} />
          </button>
        </div>
        <p className="muted tiny">The score is out of 100: color, style and season working together.</p>
      </aside>
    </div>
  );
}
