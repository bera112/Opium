import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ChatThread } from '../lib/store';
import { Icon } from './Icon';
import { trapTab } from './Modal';

interface Props {
  open: boolean;
  chats: ChatThread[];
  /** Title of the conversation on screen, if it has any messages. */
  current?: string;
  onClose: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}

const DAY = 86_400_000;

function groupOf(at: number, now = Date.now()): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  if (at >= today) return 'Today';
  if (at >= today - DAY) return 'Yesterday';
  if (at >= today - 6 * DAY) return 'Previous 7 days';
  if (at >= today - 29 * DAY) return 'Previous 30 days';
  return 'Older';
}

/** Side menu with past conversations, like the chat apps on iPhone. */
export function ChatDrawer({ open, chats, current, onClose, onOpen, onDelete, onNew }: Props) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Closed: hidden from taps, keyboard and screen readers while it slides away.
    if (layer.current) layer.current.inert = !open;
    // The page slides over with the drawer instead of sitting still under it.
    document.documentElement.classList.toggle('drawer-open', open);
    if (!open) {
      setQuery('');
      setSearching(false);
      setConfirm(null);
      return;
    }
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      trapTab(e, panel.current);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      opener?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  useEffect(() => () => document.documentElement.classList.remove('drawer-open'), []);

  useEffect(() => {
    if (searching) search.current?.focus();
  }, [searching]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...chats].sort((a, b) => b.at - a.at);
    const hits = q ? sorted.filter((c) => c.title.toLowerCase().includes(q) || c.turns.some((t) => t.content.toLowerCase().includes(q))) : sorted;
    const out: { label: string; items: ChatThread[] }[] = [];
    for (const c of hits) {
      const label = groupOf(c.at);
      const g = out.find((x) => x.label === label);
      if (g) g.items.push(c);
      else out.push({ label, items: [c] });
    }
    return out;
  }, [chats, query]);

  return createPortal(
    <div ref={layer} className={`drawer-layer ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="drawer-scrim" onClick={onClose} />
      <div ref={panel} className="drawer" role="dialog" aria-modal="true" aria-label="Chats" tabIndex={-1}>
        <div className="drawer-head">
          <h2>Chats</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close chats">
            <Icon name="close" size={18} />
          </button>
        </div>

        {searching && (
          <div className="drawer-search">
            <Icon name="search" size={17} />
            <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
          </div>
        )}

        <div className="drawer-list">
          {current && !query && (
            <div className="drawer-group">
              <button className="drawer-row current" onClick={onClose} aria-current="true">
                <span>{current}</span>
                <small>Open now</small>
              </button>
            </div>
          )}
          {groups.map((g) => (
            <div key={g.label} className="drawer-group">
              <h3>{g.label}</h3>
              <ul>
                {g.items.map((c) => (
                  <li key={c.id} className="drawer-item">
                    <button className="drawer-row" onClick={() => onOpen(c.id)}>
                      <span>{c.title}</span>
                    </button>
                    {confirm === c.id ? (
                      <button className="drawer-delete" onClick={() => onDelete(c.id)} onBlur={() => setConfirm(null)} autoFocus>
                        Delete
                      </button>
                    ) : (
                      <button className="row-icon" onClick={() => setConfirm(c.id)} aria-label={`Delete “${c.title}”`}>
                        <Icon name="trash" size={17} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!groups.length && !current && <p className="drawer-empty">{query ? 'No chats match.' : 'No chats yet'}</p>}
          {!groups.length && current && query && <p className="drawer-empty">No chats match.</p>}
        </div>

        <div className="drawer-foot">
          <button className={`icon-btn ${searching ? 'on' : ''}`} onClick={() => (searching ? (setSearching(false), setQuery('')) : setSearching(true))} aria-label={searching ? 'Close search' : 'Search chats'} aria-pressed={searching}>
            <Icon name={searching ? 'close' : 'search'} size={19} />
          </button>
          <button className="drawer-new" onClick={onNew}>
            <Icon name="newChat" size={19} /> New
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
