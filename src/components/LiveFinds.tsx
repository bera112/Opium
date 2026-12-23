import { SkeletonCards } from './Skeleton';
import { useEffect, useRef, useState } from 'react';
import type { FindsSettings, Item } from '../types';
import { price } from '../lib/money';
import { notificationsAllowed, notificationsSupported, requestNotifications } from '../lib/notify';
import { ItemArt } from './GarmentArt';
import { onRails } from './Rails';
import { Icon } from './Icon';
import { OrbStage } from './OrbStage';
import { More } from './More';
import { IS_ARTIFACT } from '../lib/platform';
import { StoreSearch } from './StoreSearch';

interface Props {
  finds: Item[];
  wardrobe: Item[];
  settings: FindsSettings;
  available: boolean;
  checkedAt?: number;
  viewedAt?: number;
  checking: boolean;
  error?: string;
  wished: Set<string>;
  owned: Set<string>;
  onOwn: (item: Item) => Promise<void> | void;
  onCheck: () => void;
  onSettings: (s: Partial<FindsSettings>) => void;
  onViewed: () => void;
  onOpen: (item: Item) => void;
  onToggleWish: (item: Item) => void;
}

const EVERY: Record<FindsSettings['every'], string> = { day: 'Every day', '3days': 'Every 3 days', week: 'Every week' };
const CURRENCIES = ['USD', 'EUR', 'GBP', 'TRY', 'CAD', 'AUD', 'JPY', 'SEK'];

function ago(t?: number): string {
  if (!t) return 'never';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function LiveFinds(p: Props) {
  const [showSettings, setShowSettings] = useState(false);
  const [notifOk, setNotifOk] = useState(false);
  // Remember what was "new" when the page opened, then mark everything as seen.
  const newSince = useRef(p.viewedAt ?? 0);
  useEffect(() => {
    p.onViewed();
    notificationsAllowed().then(setNotifOk);
    return () => p.onViewed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleNotify(on: boolean) {
    if (on && !(await notificationsAllowed())) {
      const ok = await requestNotifications();
      setNotifOk(ok);
      if (!ok) return;
    }
    p.onSettings({ notify: on });
  }

  if (!p.available && !p.finds.length)
    return (
      <div className="live">
        <div className="empty-state calm">
          <OrbStage />
          <h2>Fresh from stores</h2>
          <p>{IS_ARTIFACT ? 'New pieces picked for your closet arrive here in the Hanger app. Ideas has the full shop for now.' : 'New pieces picked for your closet will arrive here once store search is connected.'}</p>
        </div>
      </div>
    );

  return (
    <div className="live">
      <StoreSearch
        mode="shop"
        wardrobe={p.wardrobe}
        settings={p.settings}
        available={p.available}
        wished={p.wished}
        owned={p.owned}
        onToggleWish={p.onToggleWish}
        onOwn={p.onOwn}
      />
      <div className="live-line">
        <span className={`pulse ${p.available && p.settings.enabled ? 'on' : ''}`} />
        <span className="muted">{p.checking ? 'Searching the web…' : p.checkedAt ? `Checked ${ago(p.checkedAt)}` : 'Not checked yet'}</span>
        <More
          label="Store search options"
          items={[
            { label: 'Check now', icon: 'search', run: p.onCheck, disabled: p.checking || !p.available },
            { label: showSettings ? 'Close settings' : 'Search settings', icon: 'sliders', run: () => setShowSettings(!showSettings) },
          ]}
        />
      </div>

      {showSettings && (
        <section className="live-settings">
          <label className="switch">
            <input type="checkbox" checked={p.settings.enabled} onChange={(e) => p.onSettings({ enabled: e.target.checked })} />
            <span />
            Search automatically
          </label>
          <select value={p.settings.every} onChange={(e) => p.onSettings({ every: e.target.value as FindsSettings['every'] })} aria-label="How often">
            {Object.entries(EVERY).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {notificationsSupported() && (
            <label className="switch">
              <input type="checkbox" checked={p.settings.notify && notifOk} onChange={(e) => toggleNotify(e.target.checked)} />
              <span />
              Notify me about new finds
            </label>
          )}
          <label className="inline-field">
            Max price
            <input
              type="number"
              min="0"
              value={p.settings.maxPrice ?? ''}
              placeholder="Any"
              onChange={(e) => p.onSettings({ maxPrice: e.target.value ? Number(e.target.value) : undefined })}
            />
            <select value={p.settings.currency} onChange={(e) => p.onSettings({ currency: e.target.value })} aria-label="Currency">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="inline-field">
            Shop in
            <input value={p.settings.region ?? ''} placeholder="e.g. US" onChange={(e) => p.onSettings({ region: e.target.value || undefined })} />
          </label>
        </section>
      )}

      {p.error && <p className="error">{p.error}</p>}

      {p.checking && p.finds.length === 0 ? (
        <SkeletonCards n={4} label="Searching the web" />
      ) : p.finds.length === 0 ? (
        <div className="empty-state small">
          <OrbStage />
          <h2>No finds yet</h2>
          <p>Search above, or let Hanger look for pieces that suit you.</p>
          <button className="btn primary" onClick={p.onCheck} disabled={!p.available}>
            Find pieces for me
          </button>
        </div>
      ) : (
        <div className="item-grid shop stage">
          {onRails(p.finds, 2, (f) => (
            <article key={f.id} className="item-card shop-card">
              <button className="card-hit" onClick={() => p.onOpen(f)} aria-label={[f.name, f.price != null ? price(f) : undefined, f.store].filter(Boolean).join(', ')} />
              <ItemArt item={f} hung />
              <p className="name">
                {(f.foundAt ?? 0) > newSince.current && <i className="new-dot" />}
                {f.name}
              </p>
              <p className="sub">{[f.price != null ? price(f) : undefined, f.store].filter(Boolean).join(' · ')}</p>
              <button className={`heart-btn ${p.wished.has(f.id) ? 'on' : ''}`} onClick={() => p.onToggleWish(f)} aria-label={p.wished.has(f.id) ? `Remove ${f.name} from wishlist` : `Add ${f.name} to wishlist`} aria-pressed={p.wished.has(f.id)}>
                <Icon name="heart" size={17} filled={p.wished.has(f.id)} />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
