import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './Icon';
import { FilePick } from './FilePick';
import { useLongPress } from '../lib/gestures';
import { reducedMotion } from '../lib/motion';

export interface NavTab<T extends string> {
  id: T;
  label: string;
  icon: IconName;
}

export interface Shortcut {
  label: string;
  icon: IconName;
  run: () => void;
}

interface Props<T extends string> {
  tabs: NavTab<T>[];
  tab: T;
  onTab: (t: T) => void;
  badge?: Partial<Record<T, number>>;
  /** Shown when a tab is pressed and held (or right-clicked). */
  shortcuts: Partial<Record<T, Shortcut[]>>;
  /** What the + grows into. */
  onPhotos: (files: File[]) => void;
  create: Shortcut[];
  /** Counts up to open the + menu from outside. */
  grow: number;
  onSearch: () => void;
  /** Scrolled down on a phone: the bar slims to icons only. */
  small: boolean;
}

type Open = { kind: 'create' } | { kind: 'hold'; tab: string; left: number } | null;

export function NavBar<T extends string>(p: Props<T>) {
  const [open, setOpen] = useState<Open>(null);
  const menu = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const bind = useLongPress();
  useEffect(() => {
    if (p.grow) setOpen({ kind: 'create' });
  }, [p.grow]);

  // Close on outside tap or Escape; move focus into the menu so keyboard users can use it.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    menu.current?.querySelector<HTMLElement>('button, label')?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !(e.target as Element).closest?.('.add-tab')) setOpen(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(null);
        opener?.focus?.({ preventScroll: true });
      }
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', key);
    };
  }, [open]);

  // Leaving, the menu sinks back into the bar and the dark lifts, instead of both blinking out.
  useLayoutEffect(() => {
    const el = menu.current;
    const home = bar.current;
    if (!open || !el || !home || reducedMotion()) return;
    return () => {
      const ghost = el.cloneNode(true) as HTMLElement;
      ghost.classList.add('menu-ghost');
      ghost.inert = true;
      ghost.setAttribute('aria-hidden', 'true');
      home.appendChild(ghost);
      const dark = open.kind === 'create' ? document.createElement('i') : null;
      if (dark) {
        dark.className = 'menu-dark';
        home.parentElement?.prepend(dark);
      }
      window.setTimeout(() => (ghost.remove(), dark?.remove()), 200);
    };
  }, [open]);

  const run = (s: Shortcut) => {
    setOpen(null);
    s.run();
  };

  const holdItems = open?.kind === 'hold' ? (p.shortcuts[open.tab as T] ?? []) : [];

  return (
    <div ref={bar} className={`navbar ${p.small ? 'small' : ''} ${open?.kind === 'create' ? 'growing' : ''}`}>
      <nav className="tabs" aria-label="Sections">
        {p.tabs.map((t, n) => (
          <Fragment key={t.id}>
            {n === 2 && (
              <button
                className={`tab add-tab ${open?.kind === 'create' ? 'on-add' : ''}`}
                onClick={() => setOpen((o) => (o?.kind === 'create' ? null : { kind: 'create' }))}
                aria-label="Add"
                aria-expanded={open?.kind === 'create'}
                aria-haspopup="menu"
                title="Add"
              >
                <span className="add-dot">
                  <Icon name="plus" size={22} />
                </span>
              </button>
            )}
            <button
              className={`tab ${p.tab === t.id ? 'on' : ''}`}
              onClick={() => p.onTab(t.id)}
              aria-current={p.tab === t.id ? 'page' : undefined}
              aria-label={p.small ? t.label : undefined}
              aria-haspopup={p.shortcuts[t.id]?.length ? 'menu' : undefined}
              aria-keyshortcuts={p.shortcuts[t.id]?.length ? 'Shift+F10' : undefined}
              onKeyDown={(e) => {
                if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
                  e.preventDefault();
                  const el = e.currentTarget;
                  if (p.shortcuts[t.id]?.length) setOpen({ kind: 'hold', tab: t.id, left: el.offsetLeft + el.offsetWidth / 2 });
                }
              }}
              {...bind((el) => {
                if (p.shortcuts[t.id]?.length) setOpen({ kind: 'hold', tab: t.id, left: el.offsetLeft + el.offsetWidth / 2 });
              })}
            >
              <span className="tab-icon">
                <Icon name={t.icon} size={19} />
              </span>
              <span className="tab-label">{t.label}</span>
              {!!p.badge?.[t.id] && <span className="count">{p.badge[t.id]}</span>}
            </button>
          </Fragment>
        ))}
      </nav>
      <button className="nav-search" onClick={p.onSearch} aria-label="Search" title="Search">
        <Icon name="search" size={20} />
      </button>

      {open?.kind === 'create' && (
        <div ref={menu} className="grow-menu" role="menu" aria-label="Add">
          <FilePick role="menuitem" className="grow-row primary" accept="image/*" multiple onFiles={(f) => (setOpen(null), p.onPhotos(f))}>
            <span className="grow-icon">
              <Icon name="camera" size={20} />
            </span>
            <span className="grow-text">
              <b>Photos of your clothes</b>
              <small>One piece or a whole outfit in each</small>
            </span>
          </FilePick>
          {p.create.map((s) => (
            <button key={s.label} className="grow-row" role="menuitem" onClick={() => run(s)}>
              <span className="grow-icon">
                <Icon name={s.icon} size={20} />
              </span>
              <span className="grow-text">
                <b>{s.label}</b>
              </span>
            </button>
          ))}
        </div>
      )}

      {open?.kind === 'hold' && holdItems.length > 0 && (
        <div ref={menu} className="hold-menu" role="menu" aria-label="Shortcuts" style={{ ['--x' as string]: `${open.left}px` }}>
          {holdItems.map((s) => (
            <button key={s.label} role="menuitem" onClick={() => run(s)}>
              <Icon name={s.icon} size={18} />
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
