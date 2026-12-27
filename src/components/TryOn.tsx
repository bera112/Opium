import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { BodyProfile, Category, Item } from '../types';
import { CATEGORY_LABEL } from '../types';
import { price, total } from '../lib/money';
import { scoreOutfit, sortBySlot } from '../lib/outfits';
import { garmentImageForAI } from '../lib/layers';
import { aiTryOn, NotConfigured } from '../lib/ai';
import { processPhoto } from '../lib/image';
import { renderBoard, saveImage } from '../lib/share';
import { IS_ARTIFACT } from '../lib/platform';
import { boardPlaces, MOST_EXTRAS, SPOTLIGHT } from '../lib/board';
import { SpotRings } from './OutfitBoard';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';
import { FilePick } from './FilePick';

/**
 * Outfit board: the pieces laid flat, like a styled flat-lay.
 * Tap a piece to swap it, lock the ones you want to keep, shuffle the rest, drag to arrange.
 */

const SLOTS: Category[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];
const SHORT: Record<Category, string> = { outerwear: 'Layer', top: 'Top', dress: 'Dress', bottom: 'Bottom', shoes: 'Shoes', accessory: 'Extra' };
const BOARDS = [
  { id: 'outfit', label: 'Teal', bg: null },
  { id: 'black', label: 'Black', bg: '#0c0c0c' },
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
  const [board, setBoard] = useState<(typeof BOARDS)[number]['id']>('outfit');
  const [offsets, setOffsets] = useState<Record<string, { dx: number; dy: number }>>({});
  const [saved, setSaved] = useState(false);
  /** The exported board image, shown so it can be saved or long-pressed. */
  const [preview, setPreview] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  /** Short status for screen readers and small hints ("Swapped to …", "Only one combination…"). */
  const [say, setSay] = useState('');
  const [ai, setAi] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; image?: string; message?: string }>({ state: 'idle' });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);

  const cats = useMemo(() => new Set(items.map((i) => i.category)), [items]);
  const places = useMemo(() => boardPlaces(items), [items]);
  const extras = items.filter((i) => i.category === 'accessory');
  /** The piece on stage. With several extras it is the one tapped, or the newest. */
  const [tapped, setTapped] = useState<string | null>(null);
  const main = open ? (items.find((i) => i.category === open && i.id === tapped) ?? [...items].reverse().find((i) => i.category === open)) : undefined;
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
    // Extras add up: a tie and a watch and a belt. A second belt takes the first one's place.
    if (item.category === 'accessory') {
      const on = items.some((i) => i.id === item.id);
      const others = extras.filter((i) => (on ? i.id !== item.id : i.shape !== item.shape)).slice(on ? 0 : 1 - MOST_EXTRAS);
      change([...items.filter((i) => i.category !== 'accessory'), ...others, ...(on ? [] : [item])]);
      setTapped(on ? null : item.id);
      setSay(on ? `Took off ${item.name}` : `Added ${item.name}`);
      return;
    }
    let next = items.filter((i) => i.category !== item.category);
    if (item.category === 'dress') next = next.filter((i) => i.category !== 'top' && i.category !== 'bottom');
    if (item.category === 'top' || item.category === 'bottom') next = next.filter((i) => i.category !== 'dress');
    change([...next, item]);
    setSay(`Swapped to ${item.name}`);
  };
  const remove = (c: Category) => {
    change(items.filter((i) => (c === 'accessory' ? i.id !== main?.id : i.category !== c)));
    setTapped(null);
    if (c !== 'accessory' || extras.length < 2) setOpen(null);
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
    const next = [...keep, ...fill];
    const key = (l: Item[]) => l.map((i) => i.id).sort().join('|');
    const choices = (['top', 'bottom', 'shoes', 'dress'] as Category[]).reduce((n, c) => n * Math.max(1, pool.filter((i) => i.category === c).length), 1);
    setOffsets({});
    change(next);
    setSay(
      key(next) === key(items) || choices <= 2
        ? 'Few combinations with these pieces. Add more clothes for more variety.'
        : `Shuffled: ${sortBySlot(next).map((i) => i.name).join(', ')}`,
    );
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
    // The piece on stage stays put; a swipe over it scrolls the page.
    if (open) return;
    setOffsets((o) => ({ ...o, [d.id]: { dx: d.dx + (mx / r.width) * 100, dy: d.dy + (my / r.height) * 100 } }));
  };
  const up = (it: Item) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) tapPiece(it);
  };

  const tapPiece = (it: Item) => {
    setOpen(main?.id === it.id ? null : it.category);
    setTapped(it.id);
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

  const wash = document.documentElement.dataset.theme === 'light' ? '#ddefeb' : '#3b7770';
  const washFor = (b: (typeof BOARDS)[number]) => b.bg ?? wash;
  const bg = BOARDS.find((b) => b.id === board)!;
  const exportImage = async () => {
    setExporting(true);
    // The picture keeps the shape the board has on this screen, so it matches the arrangement.
    const ratio = stage.current ? stage.current.offsetHeight / stage.current.offsetWidth : undefined;
    try {
      const pieces = items.flatMap((it) => {
        const b = places[it.id];
        const o = offsets[it.id] ?? { dx: 0, dy: 0 };
        return b ? [{ item: it, x: b.x + o.dx, y: b.y + o.dy, w: b.w, h: b.h, z: b.z }] : [];
      });
      setPreview(await renderBoard(pieces, washFor(bg), board === 'outfit', ratio));
    } catch {
      setSay('Couldn’t make the image. Try again.');
    } finally {
      setExporting(false);
    }
  };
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
        <div className="board-bgs" role="radiogroup" aria-label="Board colour">
          {BOARDS.map((b) => (
            <button key={b.id} role="radio" aria-checked={board === b.id} aria-label={`${b.label} board`} className={`bg-dot ${board === b.id ? 'on' : ''}`} style={{ background: washFor(b) }} onClick={() => setBoard(b.id)} />
          ))}
        </div>
        {cost ? <p className="muted">{cost} to buy</p> : null}
      </div>

      <div ref={stage} data-noswipe className={`board board-${board}`} style={{ background: washFor(bg) }} aria-label={`Outfit: ${items.map((i) => i.name).join(', ')}`} onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
        {items.length === 0 && <p className="board-empty">Add a piece below.</p>}
        {items.map((it) => {
          const on = main?.id === it.id;
          const b = on ? SPOTLIGHT : places[it.id];
          if (!b) return null;
          const o = (!on && offsets[it.id]) || { dx: 0, dy: 0 };
          return (
            <button
              key={it.id}
              className={`board-piece ${on ? 'on' : ''}`}
              style={{ left: `${b.x + o.dx}%`, top: `${b.y + o.dy}%`, width: `${b.w}%`, height: `${b.h}%`, zIndex: on ? 9 : b.z }}
              onPointerDown={(e) => down(e, it)}
              onPointerMove={move}
              onPointerUp={() => up(it)}
              onPointerCancel={() => (drag.current = null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  tapPiece(it);
                }
              }}
              aria-label={`${it.name}. Tap to change, drag to move.`}
            >
              {on && <SpotRings />}
              <ItemArt item={it} className="board-art" laid />
              {locked.has(it.category) && (
                <span className="board-lock" aria-hidden>
                  <Icon name="lock" size={12} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="fit-pieces" role="tablist" aria-label="Pieces">
        {SLOTS.map((c) => {
          const it = items.find((i) => i.category === c);
          if (!it && (c === 'dress' || (hasDress && (c === 'top' || c === 'bottom')))) return null;
          return (
            <button
              key={c}
              role="tab"
              aria-selected={open === c}
              className={`fit-piece ${open === c ? 'on' : ''} ${it ? '' : 'empty'}`}
              onClick={() => setOpen(open === c ? null : c)}
              aria-label={it ? `${it.name}, ${CATEGORY_LABEL[c]}. Change` : `Add ${CATEGORY_LABEL[c].toLowerCase()}`}
            >
              {it ? (
                <ItemArt item={it} className="mini" />
              ) : (
                <span className="mini add">
                  <Icon name="plus" size={16} />
                </span>
              )}
              {it && locked.has(c) && (
                <span className="fit-lock" aria-hidden>
                  <Icon name="lock" size={10} />
                </span>
              )}
              <span className="fit-label">{c === 'accessory' && extras.length > 1 ? `${extras.length} extras` : SHORT[c]}</span>
            </button>
          );
        })}
        {!hasDress && candidates.some((c) => c.category === 'dress' && owned.has(c.id)) && (
          <button role="tab" aria-selected={open === 'dress'} className={`fit-piece empty ${open === 'dress' ? 'on' : ''}`} onClick={() => setOpen(open === 'dress' ? null : 'dress')} aria-label="Swap in a dress or jumpsuit">
            <span className="mini add">
              <Icon name="plus" size={16} />
            </span>
            <span className="fit-label">Dress</span>
          </button>
        )}
      </div>

      {open && (
        <div className="fit-swap" key={open}>
          {main ? <b className="fit-name">{main.name}</b> : null}
          {open === 'accessory' && extras.length < MOST_EXTRAS && options.length > 1 && <p className="muted tiny fit-hint">{extras.length ? 'Tap another to wear both' : 'Pick up to three'}</p>}
          {swapStrip}
          {items.some((i) => i.category === open) && (
            <div className="fit-swap-actions">
              <button className={`text-btn ${locked.has(open) ? 'on' : ''}`} onClick={() => toggleLock(open)} aria-pressed={locked.has(open)}>
                <Icon name={locked.has(open) ? 'lock' : 'unlock'} size={14} /> {locked.has(open) ? 'Kept when shuffling' : 'Keep when shuffling'}
              </button>
              <button className="text-btn" onClick={() => remove(open)}>
                Remove
              </button>
            </div>
          )}
        </div>
      )}

      <div className="fit-bar">
        <button className="pill solid fit-shuffle" onClick={shuffle} disabled={!pool.length}>
          <Icon name="shuffle" size={16} /> Shuffle
        </button>
        {onSave && (
          <button
            className={`icon-btn ${saved ? 'on' : ''}`}
            disabled={saved || items.length < 2}
            aria-label={saved ? 'Saved' : 'Save outfit'}
            title={saved ? 'Saved' : 'Save outfit'}
            onClick={() => {
              onSave(items, score.score, score.reasons);
              setSaved(true);
              setSay('Outfit saved');
            }}
          >
            <Icon name={saved ? 'check' : 'heart'} size={18} />
          </button>
        )}
        <button className="icon-btn" onClick={exportImage} disabled={!items.length || exporting} aria-label="Share as image" title="Share as image">
          <Icon name="share" size={18} />
        </button>
      </div>
      <p className="board-say muted tiny" role="status" aria-live="polite">
        {say}
      </p>
      {preview && (
        <div className="board-preview" role="group" aria-label="Outfit image">
          <img src={preview} onLoad={(e) => e.currentTarget.parentElement?.scrollIntoView({ behavior: 'smooth', block: 'center' })} alt={`Outfit image: ${items.map((i) => i.name).join(', ')}`} />
          <p className="muted tiny">Save it, or press and hold the image to share it.</p>
          <div className="board-bar">
            <button className="pill solid" onClick={() => void saveImage(preview, 'hanger-outfit.jpg', 'My outfit').then(() => setSay('Image saved'))}>
              <Icon name="share" size={15} /> Save image
            </button>
            <button className="pill" onClick={() => setPreview(null)}>
              Close
            </button>
          </div>
        </div>
      )}

      {aiAvailable && (
        <section className="board-onme">
          <h3>On you</h3>
          {ai.state === 'done' && ai.image ? (
            <img className="onme-result" src={ai.image} alt={`You wearing ${items.map((i) => i.name).join(', ')}`} />
          ) : (
            <p className="muted tiny">Uses your photo and these pieces. Sent to the try-on service.</p>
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
