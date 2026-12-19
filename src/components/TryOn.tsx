import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { BodyProfile, Category, Item } from '../types';
import { CATEGORY_LABEL } from '../types';
import { price, total } from '../lib/money';
import { scoreOutfit, sortBySlot } from '../lib/outfits';
import { garmentImageForAI } from '../lib/layers';
import { aiTryOn, NotConfigured } from '../lib/ai';
import { processPhoto } from '../lib/image';
import { renderOutfitCard, saveImage } from '../lib/share';
import { IS_ARTIFACT } from '../lib/platform';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';
import { FilePick } from './FilePick';

/**
 * Outfit board: the pieces laid flat, like a styled flat-lay.
 * Tap a piece to swap it, lock the ones you want to keep, shuffle the rest, drag to arrange.
 */

const SLOTS: Category[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];
type Box = { x: number; y: number; w: number; h: number; z: number };

/** Where each slot sits on the 4:5 board, in percent. Depends on which slots are filled. */
function layout(cats: Set<Category>): Partial<Record<Category, Box>> {
  if (cats.has('dress'))
    return {
      dress: { x: 6, y: 4, w: 50, h: 78, z: 2 },
      outerwear: { x: 52, y: 3, w: 44, h: 46, z: 1 },
      shoes: { x: 50, y: 66, w: 40, h: 22, z: 3 },
      accessory: { x: 58, y: 47, w: 34, h: 26, z: 3 },
    };
  if (cats.has('outerwear'))
    return {
      outerwear: { x: 3, y: 3, w: 50, h: 52, z: 1 },
      top: { x: 48, y: 5, w: 46, h: 40, z: 2 },
      bottom: { x: 10, y: 48, w: 40, h: 50, z: 2 },
      shoes: { x: 50, y: 66, w: 40, h: 22, z: 3 },
      accessory: { x: 58, y: 45, w: 34, h: 26, z: 3 },
    };
  return {
    top: { x: 6, y: 3, w: 54, h: 44, z: 2 },
    bottom: { x: 12, y: 46, w: 42, h: 52, z: 1 },
    shoes: { x: 52, y: 66, w: 40, h: 22, z: 3 },
    accessory: { x: 60, y: 38, w: 34, h: 28, z: 3 },
  };
}

const BOARDS = [
  { id: 'black', label: 'Black', bg: '#0c0c0c' },
  { id: 'stone', label: 'Stone', bg: '#e9e6e1' },
  { id: 'white', label: 'White', bg: '#ffffff' },
] as const;

interface Props {
  initial: Item[];
  candidates: Item[];
  owned: Set<string>;
  body: BodyProfile;
  /** The photoreal service is configured (server builds only). */
  aiAvailable: boolean;
  onBody: (b: Partial<BodyProfile>) => void;
  onSave?: (items: Item[], score: number, reasons: string[]) => void;
}

export function TryOn({ initial, candidates, owned, body, aiAvailable, onBody, onSave }: Props) {
  const [items, setItems] = useState<Item[]>(() => sortBySlot(initial));
  const [locked, setLocked] = useState<Set<Category>>(new Set());
  const [open, setOpen] = useState<Category | null>(null);
  const [board, setBoard] = useState<(typeof BOARDS)[number]['id']>('black');
  const [offsets, setOffsets] = useState<Record<string, { dx: number; dy: number }>>({});
  const [saved, setSaved] = useState(false);
  const [ai, setAi] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; image?: string; message?: string }>({ state: 'idle' });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);

  const cats = useMemo(() => new Set(items.map((i) => i.category)), [items]);
  const boxes = useMemo(() => layout(cats), [cats]);
  const score = useMemo(() => scoreOutfit(items), [items]);
  const cost = total(items.filter((i) => !owned.has(i.id)));
  const hasDress = cats.has('dress');

  // Shuffle from the closet when there is one; otherwise from everything on offer.
  const pool = useMemo(() => {
    const mine = candidates.filter((c) => owned.has(c.id));
    return mine.length >= 3 ? mine : candidates;
  }, [candidates, owned]);
  const options = useMemo(() => (open ? candidates.filter((c) => c.category === open) : []), [open, candidates]);

  const change = (next: Item[]) => {
    setItems(sortBySlot(next));
    setSaved(false);
    setAi({ state: 'idle' });
  };

  const swap = (item: Item) => {
    let next = items.filter((i) => i.category !== item.category);
    if (item.category === 'dress') next = next.filter((i) => i.category !== 'top' && i.category !== 'bottom');
    if (item.category === 'top' || item.category === 'bottom') next = next.filter((i) => i.category !== 'dress');
    change([...next, item]);
  };
  const remove = (c: Category) => {
    change(items.filter((i) => i.category !== c));
    setOpen(null);
  };
  const toggleLock = (c: Category) =>
    setLocked((l) => {
      const n = new Set(l);
      if (n.has(c)) n.delete(c);
      else n.add(c);
      return n;
    });

  const shuffle = () => {
    const pick = (c: Category) => {
      const current = items.find((i) => i.category === c);
      const fresh = pool.filter((i) => i.category === c && i.id !== current?.id);
      const all = fresh.length ? fresh : pool.filter((i) => i.category === c);
      return all[Math.floor(Math.random() * all.length)];
    };
    const keep = items.filter((i) => locked.has(i.category));
    const keepCats = new Set(keep.map((i) => i.category));
    const want: Category[] = keepCats.has('dress') ? ['shoes'] : ['top', 'bottom', 'shoes'];
    if (keepCats.has('outerwear') || Math.random() < 0.5) want.push('outerwear');
    if (keepCats.has('accessory') || Math.random() < 0.35) want.push('accessory');
    const fill = want.filter((c) => !keepCats.has(c)).map(pick).filter((i): i is Item => !!i);
    setOffsets({});
    change([...keep, ...fill]);
  };

  // Drag to arrange. A press without movement opens the piece's swap list.
  const down = (e: RPointerEvent, it: Item) => {
    const o = offsets[it.id] ?? { dx: 0, dy: 0 };
    drag.current = { id: it.id, x: e.clientX, y: e.clientY, dx: o.dx, dy: o.dy, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    const r = stage.current?.getBoundingClientRect();
    if (!d || !r) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.moved && Math.hypot(mx, my) < 6) return;
    d.moved = true;
    setOffsets((o) => ({ ...o, [d.id]: { dx: d.dx + (mx / r.width) * 100, dy: d.dy + (my / r.height) * 100 } }));
  };
  const up = (it: Item) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) setOpen(open === it.category ? null : it.category);
  };

  async function onPhoto(file?: File) {
    if (!file) return;
    const { dataUrl } = await processPhoto(file, IS_ARTIFACT ? 900 : 1100);
    onBody({ photo: dataUrl });
  }
  async function runAi() {
    if (!body.photo) return;
    setAi({ state: 'busy' });
    try {
      const order: Category[] = ['dress', 'top', 'outerwear', 'bottom'];
      const garments = [];
      for (const c of order) {
        const it = items.find((i) => i.category === c);
        if (!it) continue;
        garments.push({ image: await garmentImageForAI(it), category: c === 'bottom' ? ('bottoms' as const) : c === 'dress' ? ('one-pieces' as const) : ('tops' as const) });
      }
      if (!garments.length) throw new Error('Add a top, bottom or dress first.');
      const res = await aiTryOn(body.photo, garments.slice(0, 3));
      setAi({ state: 'done', image: res.image });
    } catch (e) {
      setAi({ state: 'error', message: e instanceof NotConfigured ? 'Not available in this version yet.' : (e as Error).message });
    }
  }

  const exportImage = async () => saveImage(await renderOutfitCard(items, score.score), 'hanger-outfit.jpg', 'My outfit');
  const bg = BOARDS.find((b) => b.id === board)!;
  const swapStrip = (
    <div className="swap-strip">
      {options.map((o) => (
        <button key={o.id} className={`strip-item ${items.some((i) => i.id === o.id) ? 'on' : ''}`} aria-label={`Wear ${o.name}`} aria-pressed={items.some((i) => i.id === o.id)} onClick={() => swap(o)}>
          <ItemArt item={o} className="mini" />
          {!owned.has(o.id) && <span className="strip-price">{o.price ? price(o) : 'shop'}</span>}
        </button>
      ))}
    </div>
  );

  return (
    <div className="board-screen">
      <div className="board-head">
        <h2>Outfit</h2>
        <p className="muted">
          {items.length} {items.length === 1 ? 'piece' : 'pieces'}
          {cost ? ` · ${cost} to buy` : ''}
        </p>
      </div>

      <div ref={stage} className={`board board-${board}`} style={{ background: bg.bg }} aria-label={`Outfit: ${items.map((i) => i.name).join(', ')}`}>
        {items.length === 0 && <p className="board-empty">Add a piece below.</p>}
        {items.map((it) => {
          const b = boxes[it.category];
          if (!b) return null;
          const o = offsets[it.id] ?? { dx: 0, dy: 0 };
          return (
            <button
              key={it.id}
              className={`board-piece ${open === it.category ? 'on' : ''}`}
              style={{ left: `${b.x + o.dx}%`, top: `${b.y + o.dy}%`, width: `${b.w}%`, height: `${b.h}%`, zIndex: open === it.category ? 9 : b.z }}
              onPointerDown={(e) => down(e, it)}
              onPointerMove={move}
              onPointerUp={() => up(it)}
              onPointerCancel={() => (drag.current = null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setOpen(open === it.category ? null : it.category);
                }
              }}
              aria-label={`${it.name}. Tap to change, drag to move.`}
            >
              <ItemArt item={it} className="board-art" />
              {locked.has(it.category) && (
                <span className="board-lock" aria-hidden>
                  <Icon name="lock" size={12} />
                </span>
              )}
            </button>
          );
        })}
        <div className="board-bgs" role="radiogroup" aria-label="Board colour">
          {BOARDS.map((b) => (
            <button key={b.id} role="radio" aria-checked={board === b.id} aria-label={`${b.label} board`} className={`bg-dot ${board === b.id ? 'on' : ''}`} style={{ background: b.bg }} onClick={() => setBoard(b.id)} />
          ))}
        </div>
      </div>

      <div className="board-bar">
        <button className="pill solid" onClick={shuffle} disabled={!pool.length}>
          <Icon name="shuffle" size={16} /> Shuffle
        </button>
        {onSave && (
          <button
            className="pill"
            disabled={saved || items.length < 2}
            onClick={() => {
              onSave(items, score.score, score.reasons);
              setSaved(true);
            }}
          >
            {saved ? 'Saved' : 'Save'}
          </button>
        )}
        <button className="pill" onClick={exportImage} disabled={!items.length}>
          <Icon name="share" size={15} /> Image
        </button>
      </div>

      <ul className="group-list" aria-label="Pieces">
        {SLOTS.map((c) => {
          const it = items.find((i) => i.category === c);
          if (!it && (c === 'dress' || (hasDress && (c === 'top' || c === 'bottom')))) return null;
          const isOpen = open === c;
          return (
            <li key={c} className={isOpen ? 'open' : ''}>
              <div className="group-row">
                <button className="group-main" onClick={() => setOpen(isOpen ? null : c)} aria-expanded={isOpen}>
                  {it ? (
                    <ItemArt item={it} className="mini" />
                  ) : (
                    <span className="mini add">
                      <Icon name="plus" size={16} />
                    </span>
                  )}
                  <span className="group-text">
                    <span>{it ? it.name : `Add ${CATEGORY_LABEL[c].toLowerCase()}`}</span>
                    <small>{it && !owned.has(it.id) ? `${CATEGORY_LABEL[c]} · ${it.price ? price(it) : 'to buy'}` : CATEGORY_LABEL[c]}</small>
                  </span>
                  <Icon name="chevronDown" size={16} />
                </button>
                {it && (
                  <button className={`row-icon ${locked.has(c) ? 'on' : ''}`} onClick={() => toggleLock(c)} aria-pressed={locked.has(c)} aria-label={locked.has(c) ? `Unlock ${it.name}` : `Keep ${it.name} when shuffling`}>
                    <Icon name={locked.has(c) ? 'lock' : 'unlock'} size={18} />
                  </button>
                )}
              </div>
              {isOpen && (
                <div className="group-swap">
                  {swapStrip}
                  {it && (
                    <button className="text-btn" onClick={() => remove(c)}>
                      Remove
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {!hasDress && candidates.some((c) => c.category === 'dress' && owned.has(c.id)) && (
          <li className={open === 'dress' ? 'open' : ''}>
            <div className="group-row">
              <button className="group-main" onClick={() => setOpen(open === 'dress' ? null : 'dress')} aria-expanded={open === 'dress'}>
                <span className="group-text">
                  <span>Swap in a dress or jumpsuit</span>
                </span>
                <Icon name="chevronDown" size={16} />
              </button>
            </div>
            {open === 'dress' && <div className="group-swap">{swapStrip}</div>}
          </li>
        )}
      </ul>

      {aiAvailable && (
        <section className="board-onme">
          <h3>On you</h3>
          {ai.state === 'done' && ai.image ? (
            <img className="onme-result" src={ai.image} alt={`You wearing ${items.map((i) => i.name).join(', ')}`} />
          ) : (
            <p className="muted">A photoreal render of this outfit on your own photo. Sends your photo and the pieces to the try-on service.</p>
          )}
          <div className="board-bar">
            <FilePick className="pill" accept="image/*" onFiles={(f) => onPhoto(f[0])}>
              <Icon name="camera" size={15} /> {body.photo ? 'Change photo' : 'Add a full-body photo'}
            </FilePick>
            {body.photo && (
              <button className="pill solid" onClick={runAi} disabled={ai.state === 'busy'}>
                {ai.state === 'busy' ? 'Rendering, about 30s' : 'Render on me'}
              </button>
            )}
          </div>
          {ai.state === 'error' && <p className="error">{ai.message}</p>}
        </section>
      )}
    </div>
  );
}
