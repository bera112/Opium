import { useEffect, useMemo, useRef, useState } from 'react';
import type { Category, Item, Style } from '../types';
import { currentSeason, generateOutfits, outfitKey, scoreLabel, scoreOutfit, sortBySlot } from '../lib/outfits';
import { shareOutfit } from '../lib/share';
import { tap } from '../lib/native';
import { reducedMotion } from '../lib/motion';
import { ItemArt } from './GarmentArt';
import { OutfitBoard } from './OutfitBoard';
import { More } from './More';
import { Icon } from './Icon';

interface Props {
  wardrobe: Item[];
  owned: Set<string>;
  savedKeys: Set<string>;
  onSave: (items: Item[], score: number, reasons: string[], occasion: Style | 'any') => void;
  onTryOn: (items: Item[]) => void;
  onIdeas?: () => void;
}

type RowId = 'outer' | 'top' | 'bottom' | 'shoes' | 'acc';
const ROWS: { id: RowId; label: string; short: string; optional: boolean; match: (i: Item) => boolean }[] = [
  { id: 'outer', label: 'Jacket or coat', short: 'Layer', optional: true, match: (i) => i.category === 'outerwear' },
  { id: 'top', label: 'Top or dress', short: 'Top', optional: false, match: (i) => i.category === 'top' || i.category === 'dress' },
  { id: 'bottom', label: 'Bottom', short: 'Bottom', optional: false, match: (i) => i.category === 'bottom' },
  { id: 'shoes', label: 'Shoes', short: 'Shoes', optional: false, match: (i) => i.category === 'shoes' },
  { id: 'acc', label: 'Accessory', short: 'Extra', optional: true, match: (i) => i.category === 'accessory' },
];

const NONE = '__none__';

/**
 * Mix & match: the whole look on one board. Tap a piece to swap it from the
 * rail underneath, lock the ones you like, shuffle the rest.
 */
export function MixMatch({ wardrobe, owned, savedKeys, onSave, onTryOn, onIdeas }: Props) {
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
  const [slot, setSlot] = useState<RowId | null>(null);
  const rail = useRef<HTMLDivElement>(null);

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

  // A dress needs no bottom, so that rail steps aside.
  const current = dress && slot === 'bottom' ? 'top' : slot;
  // The board comes first; the swap tray opens when you tap a piece.
  const row = rows.find((r) => r.id === current);
  const currentKey = row ? (chosen(row.id)?.id ?? NONE) : NONE;

  // Keep the piece you're wearing in the middle of the rail.
  useEffect(() => {
    const el = rail.current;
    const card = el?.querySelector<HTMLElement>('.on');
    if (el && card) el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.clientWidth) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [row?.id, currentKey]);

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
    if (!initial) void tap();
  }

  const toggleLock = (id: RowId) => {
    const n = new Set(locked);
    if (!n.delete(id)) n.add(id);
    setLocked(n);
    void tap();
  };
  const rowOf = (c: Category) => ROWS.find((r) => r.match({ category: c } as Item))!.id;
  const saved = savedKeys.has(outfitKey(items));
  if (!rows.length) return null;
  const isLocked = !!row && locked.has(row.id);

  return (
    <div className={`mix ${row ? 'open' : ''}`}>
      <OutfitBoard items={items} owned={owned} active={row && chosen(row.id)?.category} locked={(c) => locked.has(rowOf(c))} onPiece={(i) => setSlot(rowOf(i.category) === current ? null : rowOf(i.category))} />

      <div className="mix-side">
        {row && (
          <>
        <div className="mix-slots">
          <div className="chips scroll-chips" role="group" aria-label="Piece to change">
            {rows.map((r) => (
              <button key={r.id} className={`chip ${r.id === row.id ? 'on' : ''}`} aria-pressed={r.id === row.id} aria-label={r.label} disabled={r.id === 'bottom' && dress} onClick={() => setSlot(r.id)}>
                {r.short}
              </button>
            ))}
          </div>
          <button className={`icon-btn mix-lock ${isLocked ? 'on' : ''}`} onClick={() => toggleLock(row.id)} aria-pressed={isLocked} aria-label={`Keep this ${row.label.toLowerCase()} when shuffling`} title="Keep this piece when you shuffle">
            <Icon name={isLocked ? 'lock' : 'unlock'} size={17} />
          </button>
        </div>

        <div className="mix-rail" ref={rail} data-noswipe key={row.id}>
          {row.options.map((o) => {
            const key = o ? o.id : NONE;
            const on = currentKey === key;
            return (
              <button
                key={key}
                className={`mix-option ${on ? 'on' : ''}`}
                aria-label={o ? o.name : `No ${row.label.toLowerCase()}`}
                aria-pressed={on}
                onClick={() => {
                  setPick((p) => ({ ...p, [row.id]: key }));
                  void tap();
                }}
              >
                {o ? <ItemArt item={o} /> : <span className="art none">None</span>}
              </button>
            );
          })}
        </div>

          </>
        )}

        <p className="mix-verdict" role="status">
          {complete ? (
            <>
              <b>{scoreLabel(score)} match</b> {row ? reasons[0] : 'Tap a piece to change it.'}
            </>
          ) : (
            'Pick a top, bottom and shoes'
          )}
        </p>

        <div className="actions mix-actions">
          <button className="btn primary" onClick={() => shuffle()}>
            <Icon name="shuffle" size={16} /> Shuffle
          </button>
          <button className="btn ghost" disabled={!complete || saved} onClick={() => onSave(items, score, reasons, 'any')}>
            {saved ? 'Saved' : 'Save'}
          </button>
          <More
            label="More for this outfit"
            items={[
              { label: row ? 'Done swapping' : 'Swap or add a piece', icon: 'layers', run: () => setSlot(row ? null : (rows.find((r) => r.optional && !chosen(r.id))?.id ?? 'top')) },
              { label: 'Style it', icon: 'person', run: () => onTryOn(items), disabled: !complete },
              { label: 'Save as image', icon: 'share', run: () => shareOutfit(items, score), disabled: !complete },
              ...(onIdeas ? [{ label: 'See ready-made ideas', icon: 'sparkle' as const, run: onIdeas }] : []),
            ]}
          />
        </div>
      </div>
    </div>
  );
}
