import { useEffect, useRef, useState } from 'react';
import type { Item, Shape, Style } from '../types';
import { CATEGORIES, CATEGORY_LABEL, SHAPES } from '../types';
import { PALETTE, pieceName } from '../lib/colors';
import { PIECE, processPieces, type Photo } from '../lib/image';
import { describeGarment } from '../lib/ai';
import { uid } from '../lib/store';
import { DEFAULT_STYLES, seasonsFor } from '../lib/styles';
import { Icon } from './Icon';
import { OrbStage } from './OrbStage';
import { onRails, StoredArt } from './Rails';
import { ShapeChips } from './ShapeChips';

/** A photo's piece while you check it: the finished item plus what we guessed. */
interface Piece extends Item {
  guesses: Shape[];
  /** The name was typed or read from the photo, so it no longer follows the type and color. */
  named?: boolean;
  touched?: boolean;
  reading?: boolean;
}

const MOST = 60;

interface Props {
  files: File[];
  autoFill: boolean;
  onAdd: (items: Item[]) => void;
  onCancel: () => void;
  /** Closed with pieces still on the rail: hands them over, so a slip of the thumb loses nothing. */
  onLeft?: (items: Item[]) => void;
}

/** Adding photos: each piece is cut out and hung up in front of you. Tap one to correct it. */
export function BulkAdd({ files, autoFill, onAdd, onCancel, onLeft }: Props) {
  const total = Math.min(files.length, MOST);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [done, setDone] = useState(0);
  const [unread, setUnread] = useState(0);
  const [openId, setOpenId] = useState<string>();
  const alive = useRef(true);
  const started = useRef(false);
  const added = useRef(false);
  const ready = useRef<Item[]>([]);
  ready.current = pieces.map(({ guesses: _g, named: _n, touched: _t, reading: _r, ...item }) => ({ ...item, name: item.name.trim() || pieceName(item.color, SHAPES[item.shape].label) }));
  const working = done < total;
  const count = Math.max(total, pieces.length);
  const perRow = count === 1 ? 1 : count <= 4 ? 2 : 3;
  const open = pieces.find((p) => p.id === openId);

  useEffect(() => {
    alive.current = true;
    if (!started.current) {
      started.current = true;
      void run();
    }
    return () => {
      alive.current = false;
      // A development double-mount also lands here, with nothing hung up yet.
      if (!added.current && ready.current.length) onLeft?.(ready.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run() {
    const now = Date.now();
    const reads: Promise<void>[] = [];
    for (const [n, f] of files.slice(0, MOST).entries()) {
      try {
        let k = 0;
        const hang = ({ dataUrl, color, shapes = [] }: Photo) => {
          if (!alive.current) return;
          const shape = shapes[0] ?? 'tee';
          const id = uid('own');
          const addedAt = now + n + k++ / 100;
          setPieces((ps) => [
            ...ps,
            { id, image: dataUrl, color, shape, category: SHAPES[shape].category, guesses: shapes, name: pieceName(color, SHAPES[shape].label), styles: DEFAULT_STYLES[shape], seasons: seasonsFor(shape), addedAt, reading: autoFill },
          ]);
          if (autoFill) reads.push(read(id, dataUrl));
        };
        const found = await processPieces(f, PIECE, true, hang);
        if (!alive.current) return;
        // Photos that had to be cut out another way come back all at once.
        if (!k) found.forEach(hang);
        // Two readings at a time keep it quick without flooding the service.
        while (reads.length >= 2) await reads.shift();
      } catch {
        setUnread((x) => x + 1);
      }
      if (!alive.current) return;
      setDone(n + 1);
    }
  }

  async function read(id: string, image: string) {
    const g = await describeGarment(image).catch(() => null);
    setPieces((ps) =>
      ps.map((p) => {
        if (p.id !== id) return p;
        if (!g?.isClothing || p.touched) return { ...p, reading: false };
        const styles: Style[] = g.styles.length ? g.styles : DEFAULT_STYLES[g.shape];
        return { ...p, reading: false, shape: g.shape, category: SHAPES[g.shape].category, name: g.name || p.name, named: !!g.name, color: g.color || p.color, styles, seasons: g.seasons.length ? g.seasons : p.seasons, brand: g.brand || undefined };
      }),
    );
  }

  const change = (id: string, next: Partial<Piece>) =>
    setPieces((ps) =>
      ps.map((p) => {
        if (p.id !== id) return p;
        const q = { ...p, ...next, touched: true };
        if (next.shape) Object.assign(q, { category: SHAPES[next.shape].category, styles: DEFAULT_STYLES[next.shape], seasons: seasonsFor(next.shape, q.name) });
        return q.named ? q : { ...q, name: pieceName(q.color, SHAPES[q.shape].label) };
      }),
    );
  const leaveOut = (id: string) => (setPieces((ps) => ps.filter((p) => p.id !== id)), setOpenId(undefined));

  function submit() {
    added.current = true;
    onAdd(ready.current);
  }

  const left = files.length - total;
  const notes = [
    unread ? `${unread === 1 ? 'One file' : `${unread} files`} couldn’t be opened as a photo, so ${unread === 1 ? 'it was' : 'they were'} left out.` : '',
    left ? `That’s ${MOST} at once. Add the other ${left} next.` : '',
  ].filter(Boolean);

  return (
    <div className="bulk" data-noswipe>
      <h2>{count === 1 ? 'Your piece' : 'Your pieces'}</h2>
      <p className="muted" role="status">
        {working ? (total === 1 ? 'Cutting it out of the photo…' : `Hanging up ${Math.min(done + 1, total)} of ${total}…`) : pieces.length ? count === 1 ? 'Tap it to fix anything that’s off.' : 'Tap a piece to fix anything that’s off.' : 'None of these could be added.'}
      </p>
      {total > 1 && <i className="bulk-progress" aria-hidden="true" style={{ '--done': done / total, opacity: working ? 1 : 0 } as React.CSSProperties} />}

      {!pieces.length && (working ? <OrbStage mood="thinking" /> : <OrbStage />)}
      <div className="item-grid stage bulk-grid" data-n={perRow}>
        {onRails(pieces, perRow, (p) => (
          <button key={p.id} className={`item-card bare ${p.id === openId ? 'on' : ''}`} onClick={() => setOpenId(p.id === openId ? undefined : p.id)} aria-label={`${p.name}. Change`}>
            <StoredArt item={p} />
            <span className="bulk-name">{p.reading ? 'Looking…' : p.name}</span>
          </button>
        ))}
      </div>
      {!working && notes.map((n) => <p key={n} className="muted tiny bulk-note">{n}</p>)}

      <div className="bulk-foot">
        {open ? (
          <div className="bulk-fix" role="group" aria-label={`Change ${open.name}`}>
            <input value={open.named ? open.name : ''} placeholder={open.name} onChange={(e) => change(open.id, { name: e.target.value, named: !!e.target.value })} aria-label="Name" />
            <ShapeChips guesses={open.guesses.includes(open.shape) ? open.guesses : [open.shape, ...open.guesses.slice(0, 2)]} shape={open.shape} onPick={(shape) => change(open.id, { shape })} />
            <div className="swatches one-line" role="group" aria-label="Color">
              {PALETTE.map((c) => (
                <button type="button" key={c.hex} className={`swatch ${c.hex === open.color ? 'on' : ''}`} style={{ background: c.hex }} title={c.name} aria-label={c.name} aria-pressed={c.hex === open.color} onClick={() => change(open.id, { color: c.hex })} />
              ))}
            </div>
            <div className="bulk-fix-row">
              <select value={open.shape} onChange={(e) => change(open.id, { shape: e.target.value as Shape })} aria-label="Type">
                {CATEGORIES.map((c) => (
                  <optgroup key={c} label={CATEGORY_LABEL[c]}>
                    {(Object.keys(SHAPES) as Shape[])
                      .filter((s) => SHAPES[s].category === c)
                      .map((s) => (
                        <option key={s} value={s}>
                          {SHAPES[s].label}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <button className="btn ghost" onClick={() => leaveOut(open.id)}>
                Leave out
              </button>
              <button className="btn primary" onClick={() => setOpenId(undefined)}>
                <Icon name="check" size={16} /> Done
              </button>
            </div>
          </div>
        ) : !working && !pieces.length ? (
          <button className="btn primary" onClick={onCancel}>
            Back
          </button>
        ) : (
          <button className="btn primary" disabled={working} onClick={submit}>
            {working ? 'One moment' : `Add ${pieces.length === 1 ? 'it' : `all ${pieces.length}`} to your closet`}
          </button>
        )}
      </div>
    </div>
  );
}
