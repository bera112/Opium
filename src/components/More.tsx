import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './Icon';

export interface MoreItem {
  label: string;
  icon?: IconName;
  run: () => void;
  disabled?: boolean;
}

/**
 * A quiet "more" button that holds the secondary actions of a screen, so each
 * screen shows one main action and the rest are one tap away.
 */
export function More({ items, label = 'More', className = '', icon = 'more' }: { items: MoreItem[]; label?: string; className?: string; icon?: IconName }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        root.current?.querySelector<HTMLElement>('.more-btn')?.focus();
      }
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    root.current?.querySelector<HTMLElement>('.more-menu button:not([disabled])')?.focus();
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);

  // Rows without an icon still line up with the ones that have one.
  const iconed = items.some((i) => i.icon);
  return (
    <div className={`more ${className}`} ref={root}>
      <button className="icon-btn more-btn" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={icon} size={18} />
      </button>
      {open && (
        <div className="more-menu" role="menu">
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              disabled={it.disabled}
              onClick={() => {
                setOpen(false);
                it.run();
              }}
            >
              {it.icon ? <Icon name={it.icon} size={17} /> : iconed && <span className="no-icon" />}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
