import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Category, Item, Style } from '../types';
import { currentSeason, generateOutfits, hasChoice, outfitKey, scoreOutfit, sortBySlot, nextLook } from '../lib/outfits';
import { shareOutfit } from '../lib/share';
import { tap } from '../lib/native';
import { OutfitBoard } from './OutfitBoard';
import { More } from './More';
import { PieceRail } from './PieceRail';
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
 * Mix & match: the whole look fills the screen. Swipe a piece to change it, or tap
 * it to see every option, keep the ones you like and shuffle the rest.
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
  // The first look is picked before anything shows, so only one look makes an entrance.
  const [ready, setReady] = useState(false);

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

  // Start on a good outfit.
  useLayoutEffect(() => {
    shuffle(true);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length]);

  /** Looks Shuffle has already shown, so it doesn't bounce between two. */
  const shown = useRef<string[]>([]);
  function shuffle(initial = false) {
    const lock = (Object.keys(pick) as RowId[])
      .filter((id) => locked.has(id))
      .map(chosen)
      .filter((x): x is Item => !!x);
    const opts = { lock, seed: seed + 1, limit: 80, diverse: false, tries: 2000 };
    let pool = generateOutfits(wardrobe, { ...opts, season: currentSeason() });
    if (!pool.length) pool = generateOutfits(wardrobe, opts);
    // The best look not shown lately; once they've all been seen, start over.
    const key = (o: { items: Item[] }) => o.items.map((i) => i.id).sort().join();
    const unseen = pool.filter((o) => !shown.current.includes(key(o)));
    if (!unseen.length) shown.current = shown.current.slice(-1);
    const best = nextLook(unseen, shown.current.map((k) => k.split(','))) ?? pool.find((o) => !shown.current.includes(key(o))) ?? pool[0];
    if (best) shown.current.push(key(best));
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
  const set = (id: RowId, item: string | null) => setPick((p) => ({ ...p, [id]: item ?? NONE }));
  /** Swiping a piece: the next one of its kind (never "none"; that's in the rail). */
  const swap = (item: Item, step: 1 | -1) => {
    const id = rowOf(item.category);
    const list = rows.find((r) => r.id === id)!.options.filter((o): o is Item => !!o);
    if (list.length < 2) return;
    set(id, list[(list.findIndex((o) => o.id === item.id) + step + list.length) % list.length].id);
    void tap();
  };
  const more = hasChoice(wardrobe);
  const missing = rows.filter((r) => !chosen(r.id) && !(dress && r.id === 'bottom'));

  return (
    <div className={`mix ${row ? 'open' : ''}`}>
      <OutfitBoard
        stage
        cheer={saved}
        items={ready ? items : []}
        owned={owned}
        active={row && chosen(row.id)?.category}
        locked={(c) => locked.has(rowOf(c))}
        onPiece={(i) => setSlot(rowOf(i.category) === current ? null : rowOf(i.category))}
        onSwap={swap}
        onRest={() => setSlot(null)}
      />

      <div className="mix-side">
        {row ? (
          <div className="mix-pick">
            <PieceRail key={row.id} options={row.options} value={chosen(row.id)?.id ?? null} onPick={(id) => set(row.id, id)} noneLabel={`No ${row.label.toLowerCase()}`} />
            <div className="mix-name">
              <button className={`icon-btn mix-lock ${isLocked ? 'on' : ''}`} onClick={() => toggleLock(row.id)} aria-pressed={isLocked} aria-label={`Keep this ${row.label.toLowerCase()} when shuffling`} title="Keep this piece when you shuffle">
                <Icon name={isLocked ? 'lock' : 'unlock'} size={17} />
              </button>
              <b role="status">{chosen(row.id)?.name ?? `No ${row.label.toLowerCase()}`}</b>
              <button className="icon-btn" onClick={() => setSlot(null)} aria-label="Done" title="Done">
                <Icon name="check" size={18} />
              </button>
            </div>
          </div>
        ) : (
          <p className="mix-verdict" role="status">
            {complete ? !more ? 'Add one more piece to mix and match' : window.matchMedia('(hover: hover)').matches ? 'Click a piece to change it' : 'Swipe a piece to change it' : 'Pick a top, bottom and shoes'}
          </p>
        )}

        <div className="actions mix-actions">
          <button className={`icon-btn save-look ${saved ? 'on' : ''}`} disabled={!complete || saved} aria-label={saved ? 'Saved' : 'Save'} title={saved ? 'Saved' : 'Save'} onClick={() => onSave(items, score, reasons, 'any')}>
            <Icon name="heart" size={21} filled={saved} />
          </button>
          {more ? (
            <button className="btn primary" onClick={() => shuffle()}>
              <Icon name="shuffle" size={16} /> Shuffle
            </button>
          ) : (
            <button className="btn primary" disabled={!complete} onClick={() => onTryOn(items)}>
              Style it
            </button>
          )}
          <More
            label="More for this outfit"
            items={[
              ...missing.map((r) => ({ label: `Add ${r.id === 'outer' ? 'a jacket' : r.id === 'acc' ? 'an accessory' : r.label.toLowerCase()}`, icon: 'plus' as const, run: () => setSlot(r.id) })),
              ...(more ? [{ label: 'Style it', icon: 'person' as const, run: () => onTryOn(items), disabled: !complete }] : []),
              { label: 'Save as image', icon: 'share', run: () => shareOutfit(items), disabled: !complete },
              ...(onIdeas ? [{ label: 'Ready-made ideas', icon: 'sparkle' as const, run: onIdeas }] : []),
            ]}
          />
        </div>
      </div>
    </div>
  );
}
