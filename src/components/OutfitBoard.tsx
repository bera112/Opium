import { useLayoutEffect, useRef } from 'react';
import type { Category, Item } from '../types';
import { SPOTLIGHT, SPOTLIGHT_SHELF, sits, wardrobeLayout } from '../lib/board';
import { useSwipe } from '../lib/gestures';
import { price } from '../lib/money';
import { BLOOM, gsap, reducedMotion, whenLaunched } from '../lib/motion';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';
import { Orb } from './Orb';

interface Props {
  items: Item[];
  /** Tapping a piece: open it, or pick it to swap. */
  onPiece?: (item: Item) => void;
  /** Swiping one piece sideways: the next (1) or the one before (-1) takes its place. */
  onSwap?: (item: Item, step: 1 | -1) => void;
  /** Swiping the whole look: another outfit. */
  onNext?: (step: 1 | -1) => void;
  /** Tapping anywhere on the look, when the pieces aren't separate buttons. */
  onLook?: () => void;
  /** Tapping beside the pieces while one has the stage. */
  onRest?: () => void;
  /** The category being changed right now. */
  active?: Category;
  locked?: (c: Category) => boolean;
  /** Pieces you don't own yet carry their price. */
  owned?: Set<string>;
  /** Landscape: pieces side by side. */
  wide?: boolean;
  /** The main look on a screen: lights the room and gets the full entrance. */
  stage?: boolean;
  /** Turning true makes the orb pop up, pleased: you wore it, or saved it. */
  cheer?: boolean;
}

/** Light leaving the piece that just took the stage. */
export const SpotRings = () => (
  <span className="spot-rings" aria-hidden="true">
    <i />
    <i />
  </span>
);

/** One outfit hanging on its rails as a whole look. */
export function OutfitBoard({ items, onPiece, onSwap, onNext, onLook, onRest, active, locked, owned, wide, stage, cheer }: Props) {
  const { boxes, rails, shelves } = wardrobeLayout(items);
  const main = active && items.find((i) => i.category === active);
  const mainSits = !!main && sits(main);
  const root = useRef<HTMLElement>(null);
  const held = useRef<HTMLElement | null>(null);
  const swipes = !!(onSwap || onNext);
  useEntrance(root, items, !!stage, !!cheer, items.filter((i) => locked?.(i.category)).map((i) => i.id).join());

  const swipe = (step: 1 | -1) => {
    const it = items.find((i) => i.id === held.current?.dataset.id);
    if (onSwap && it) onSwap(it, step);
    else if (onNext) onNext(step);
  };
  useSwipe(root, {
    enabled: swipes,
    onLeft: () => swipe(1),
    onRight: () => swipe(-1),
    onDrag: (dx) => {
      const el = onSwap ? held.current : root.current;
      if (!el) return;
      el.style.translate = dx == null ? '' : `${dx * 0.6}px 0`;
      el.style.opacity = dx == null ? '' : String(Math.max(0.35, 1 - Math.abs(dx) / 260));
    },
  });

  // While one piece has the stage, only what holds it up stays.
  const rods = (
    <>
      {rails.map((r, n) => (
        <i key={r.y} className={`rod ${main && (n || mainSits) ? 'away' : ''}`} style={{ top: `${r.y}%`, width: `${r.w}%` }} aria-hidden="true" />
      ))}
      {shelves.map((y, n) => (
        <i key={`s${n}`} className={`shelf ${main ? 'away' : ''}`} style={{ top: `${y}%`, left: '49%' }} aria-hidden="true" />
      ))}
      {mainSits && <i className="shelf" style={{ top: `${SPOTLIGHT_SHELF.y + SPOTLIGHT_SHELF.h}%`, left: 0 }} aria-hidden="true" />}
    </>
  );
  const body = items.map((i) => {
    // The piece you picked comes to the middle and is the main thing.
    const b = active === i.category ? (sits(i) ? SPOTLIGHT_SHELF : { ...SPOTLIGHT, y: rails[0].y }) : boxes[i.category];
    if (!b) return null;
    const Piece = onPiece ? 'button' : 'div';
    return (
      <Piece
        key={i.id}
        data-id={i.id}
        className={`look-piece ${active === i.category ? 'on' : ''}`}
        style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%`, zIndex: b.z }}
        onClick={onPiece && (() => onPiece(i))}
        aria-label={onPiece ? i.name : undefined}
        aria-pressed={active ? active === i.category : undefined}
        title={i.name}
      >
        {active === i.category && <SpotRings />}
        <ItemArt item={i} className="look-art" stored={sits(i) ? 'shelf' : active !== i.category && boxes[i.category]!.y === 50 ? undefined : 'rail'} />
        {locked?.(i.category) && (
          <span className="look-lock">
            <Icon name="lock" size={12} />
          </span>
        )}
        {owned && !owned.has(i.id) && <span className="tag-buy">{i.price ? price(i) : 'Shop'}</span>}
      </Piece>
    );
  });
  const cls = `look ${wide ? 'wide' : ''} ${stage ? 'staged' : ''} ${active ? 'picking' : ''}`;
  if (onLook)
    return (
      <button ref={root as React.RefObject<HTMLButtonElement>} type="button" className={cls} onClick={onLook} aria-label={`Open outfit: ${items.map((i) => i.name).join(', ')}`}>
        {rods}
        {body}
      </button>
    );
  return (
    <div
      ref={root as React.RefObject<HTMLDivElement>}
      className={cls}
     
      onClick={active && onRest ? (e) => !(e.target as Element).closest('.look-piece.on') && !(e.target as Element).closest('button') && onRest() : undefined}
      {...(swipes ? { 'data-noswipe': '', onTouchStart: (e: React.TouchEvent) => (held.current = (e.target as Element).closest<HTMLElement>('.look-piece')) } : {})}
    >
      {rods}
      {body}
      {stage && (
        <div className="look-fx" aria-hidden="true">
          <i className="light-ring" />
          <i className="light-ring" />
          <span className="look-orb">
            <Orb size={92} mood="happy" />
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * The opening scene, replayed by clothes. New pieces bloom out of the middle behind a ring
 * of light. When a whole look changes, the old one falls into the orb and the orb throws
 * out the next. Swapping one piece only stirs that piece. Taps are never blocked, and a
 * new change finishes the one before it.
 */
function useEntrance(root: React.RefObject<HTMLElement>, items: Item[], stage: boolean, cheer: boolean, locks: string) {
  const known = useRef(new Map<string, HTMLElement>());
  const running = useRef<gsap.core.Timeline | null>(null);
  // Sorted: the same pieces in another order are still the same look.
  const ids = items.map((i) => i.id).sort().join();
  const was = useRef({ cheer, locks, ids });

  const stop = () => {
    running.current?.progress(1).kill();
    running.current = null;
    root.current?.querySelectorAll('.ghost').forEach((g) => g.remove());
  };
  const rings = (tl: gsap.core.Timeline, at: number, spot?: HTMLElement | null) => {
    const els = root.current?.querySelectorAll<HTMLElement>('.light-ring');
    if (!els?.length) return;
    const [left, top] = spot ? [`${spot.offsetLeft + spot.offsetWidth / 2}px`, `${spot.offsetTop + spot.offsetHeight / 2}px`] : ['50%', '50%'];
    gsap.set(els, { left, top });
    tl.fromTo(els, { scale: 0.4, opacity: 0.8 }, { scale: spot ? 1.5 : 3, opacity: 0, duration: spot ? 0.7 : 1.1, stagger: 0.16, ease: 'power2.out' }, at);
  };

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    stop();
    const before = known.current;
    const now = new Map(Array.from(el.querySelectorAll<HTMLElement>(':scope > .look-piece')).map((p) => [p.dataset.id!, p]));
    known.current = now;
    if (reducedMotion()) return;
    // Pieces still waiting in the dark (the look changed before the opening ended) count as new.
    const fresh = [...now].filter(([id, p]) => !before.has(id) || p.querySelector<HTMLElement>('.look-art')?.style.opacity === '0').map(([, p]) => p);
    const gone = [...before].filter(([id]) => !now.has(id)).map(([, p]) => p);
    if (!fresh.length && !gone.length) return;
    const r = el.getBoundingClientRect();
    if (!stage && (r.top > innerHeight || r.bottom < 0)) return;
    const whole = !before.size || fresh.length > 1;
    const arts = fresh.map((p) => p.querySelector<HTMLElement>('.look-art')!).filter(Boolean);
    const pull = (p: HTMLElement, k: number) => ({ x: (el.clientWidth / 2 - p.offsetLeft - p.offsetWidth / 2) * k, y: (el.clientHeight / 2 - p.offsetTop - p.offsetHeight / 2) * k });

    gsap.set(arts, { opacity: 0 });
    const off = whenLaunched(() => {
      const tl = gsap.timeline();
      running.current = tl;
      const fx = el.querySelector('.look-fx');
      gone.forEach((old) => {
        const g = old.cloneNode(true) as HTMLElement;
        g.classList.add('ghost');
        g.removeAttribute('data-id');
        (fx ?? el).appendChild(g);
        tl.to(g, { ...(whole ? pull(g, 1) : {}), scale: 0.15, opacity: 0, filter: 'blur(10px)', duration: 0.34, ease: 'power2.in', onComplete: () => g.remove() }, 0);
      });
      const orb = whole && gone.length ? el.querySelector('.look-orb') : null;
      if (orb)
        tl.fromTo(orb, { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: 'back.out(2)' }, 0.12)
          .to(orb, { scale: 1.5, opacity: 0, duration: 0.3, ease: 'power2.in' }, 0.44);
      const start = orb ? 0.42 : gone.length ? 0.12 : 0.04;
      arts.forEach((a, n) => {
        const o = whole ? pull(fresh[n], 0.8) : { x: 0, y: 0 };
        tl.fromTo(a, { ...BLOOM.from, ...o, ...(stage ? {} : { filter: 'none' }) }, { ...BLOOM.to, x: 0, y: 0 }, start + n * 0.055);
      });
      if (stage) rings(tl, start, whole ? null : fresh[0]);
    });
    return off;
  }, [ids, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const old = was.current;
    was.current = { cheer, locks, ids };
    const el = root.current;
    if (!el || !stage || reducedMotion()) return;
    // Landing on a look that was already worn or saved is not news.
    if (cheer && !old.cheer && ids === old.ids) {
      stop();
      const orb = el.querySelector('.look-orb');
      const tl = gsap.timeline();
      running.current = tl;
      tl.fromTo(orb, { scale: 0.2, opacity: 0, y: 0 }, { scale: 1.25, opacity: 1, duration: 0.45, ease: 'back.out(2.2)' }, 0).to(orb, { y: -70, scale: 0.6, opacity: 0, duration: 0.45, ease: 'power2.in', clearProps: 'transform' }, 0.95);
      rings(tl, 0.1);
      tl.fromTo(el.querySelectorAll(':scope > .look-piece .look-art'), { scale: 1 }, { scale: 0.9, duration: 0.22, yoyo: true, repeat: 1, ease: 'power2.out', stagger: 0.03, clearProps: 'transform' }, 0);
      return;
    }
    const added = locks.split(',').find((id) => id && !old.locks.split(',').includes(id));
    if (added && locks !== old.locks) rings(gsap.timeline(), 0, known.current.get(added));
  }, [cheer, locks, ids, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps
}
