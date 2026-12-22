import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../types';
import { Icon } from './Icon';
import { ItemArt } from './GarmentArt';
import { colorName } from '../lib/colors';
import { trapTab } from './Modal';

interface Props {
  closet: Item[];
  saved: Item[];
  shop: Item[];
  onPick: (item: Item) => void;
  onAsk: (q: string) => void;
  onClose: () => void;
}

const words = (i: Item) => `${i.name} ${i.brand ?? ''} ${i.store ?? ''} ${colorName(i.color)} ${i.category} ${i.shape} ${i.styles.join(' ')} ${i.seasons.join(' ')}`.toLowerCase();

function match(list: Item[], q: string, n: number) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return list.filter((i) => {
    const w = words(i);
    return terms.every((t) => w.includes(t.replace(/s$/, '')));
  }).slice(0, n);
}

/** Search everything from the bottom of the screen, where the thumb already is. */
export function SearchSheet({ closet, saved, shop, onPick, onAsk, onClose }: Props) {
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    input.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      trapTab(e, box.current);
    };
    window.addEventListener('keydown', key);
    document.documentElement.classList.add('searching');
    return () => {
      window.removeEventListener('keydown', key);
      document.documentElement.classList.remove('searching');
      opener?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  const groups = useMemo(
    () =>
      [
        { title: 'Your closet', items: match(closet, q, 12) },
        { title: 'Saved', items: match(saved, q, 6) },
        { title: 'In the shop', items: match(shop, q, 8) },
      ].filter((g) => g.items.length),
    [closet, saved, shop, q],
  );
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="search-layer" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="search-sheet" role="dialog" aria-modal="true" aria-label="Search">
        <div className="search-results" aria-live="polite">
          {q.trim() && !total && (
            <div className="search-none">
              <p>Nothing called “{q.trim()}” yet.</p>
              <button className="btn ghost small" onClick={() => onAsk(q.trim())}>
                Ask Hanger instead
              </button>
            </div>
          )}
          {groups.map((g) => (
            <section key={g.title}>
              <h3>{g.title}</h3>
              <ul>
                {g.items.map((i) => (
                  <li key={i.id}>
                    <button className="search-hit" onClick={() => onPick(i)}>
                      <ItemArt item={i} className="search-art" />
                      <span>
                        <b>{i.name}</b>
                        <small>{[i.name.toLowerCase().includes(colorName(i.color).toLowerCase()) ? '' : colorName(i.color), i.brand ?? i.store].filter(Boolean).join(' · ')}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <form
          className="search-bar"
          onSubmit={(e) => {
            e.preventDefault();
            const first = groups[0]?.items[0];
            if (first) onPick(first);
            else if (q.trim()) onAsk(q.trim());
          }}
        >
          <Icon name="search" size={18} />
          <input ref={input} type="search" enterKeyHint="search" placeholder="Search your closet and the shop" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search your closet and the shop" />
          <button type="button" className="text-btn" onClick={onClose}>
            Cancel
          </button>
        </form>
      </div>
    </div>
  );
}
