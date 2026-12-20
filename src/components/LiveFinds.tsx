import { SkeletonCards } from './Skeleton';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FindsSettings, Item } from '../types';
import { matchStats } from '../lib/outfits';
import { price } from '../lib/money';
import { notificationsAllowed, notificationsSupported, requestNotifications } from '../lib/notify';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';
import { shopClicked, shopLink } from '../lib/buy';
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
  onTryOn: (items: Item[]) => void;
  onDismiss: (id: string) => void;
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

  const stats = useMemo(() => new Map(p.finds.map((f) => [f.id, matchStats(f, p.wardrobe)])), [p.finds, p.wardrobe]);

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
        <button className="icon-btn" onClick={p.onCheck} disabled={p.checking || !p.available} aria-label="Check now" title="Check now">
          <Icon name="search" size={17} />
        </button>
        <button className="icon-btn" onClick={() => setShowSettings(!showSettings)} aria-expanded={showSettings} aria-label="Search settings" title="Settings">
          <Icon name="sliders" size={17} />
        </button>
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
          <h2>No finds yet</h2>
          <p>Tap search and Hanger looks for pieces that suit you.</p>
        </div>
      ) : (
        <div className="find-grid">
          {p.finds.map((f) => {
            const s = stats.get(f.id)!;
            const isNew = (f.foundAt ?? 0) > newSince.current;
            return (
              <article key={f.id} className="find">
                <button className="find-art" onClick={() => p.onOpen(f)}>
                  <ItemArt item={f} />
                  {isNew && <span className="ribbon">New</span>}
                </button>
                <button className={`heart-btn ${p.wished.has(f.id) ? 'on' : ''}`} onClick={() => p.onToggleWish(f)} aria-label={p.wished.has(f.id) ? `Remove ${f.name} from wishlist` : `Add ${f.name} to wishlist`} aria-pressed={p.wished.has(f.id)}>
                  <Icon name="heart" size={17} filled={p.wished.has(f.id)} />
                </button>
                <div className="find-body">
                  <b>{f.name}</b>
                  <span className="sub">
                    {f.store}
                    {f.price != null && <> · {price(f)}</>}
                  </span>
                  {f.why && <p>{f.why}</p>}
                  <span className={`match ${s.partners >= 6 ? 'hi' : s.partners >= 3 ? 'mid' : 'lo'}`}>
                    {s.outfits ? `+${s.outfits} outfits · ${s.partners} pieces` : 'Hard to style yet'}
                  </span>
                  <div className="actions">
                    <button className="btn ghost small" onClick={() => p.onTryOn([f])}>
                      Style it
                    </button>
                    {f.url && (
                      <a className="btn primary small" href={shopLink(f).href} onClick={() => shopClicked(f)} target="_blank" rel="noreferrer noopener sponsored">
                        Shop <Icon name="external" size={14} />
                      </a>
                    )}
                    <button className="btn ghost small icon-only" onClick={() => p.onDismiss(f.id)} aria-label={`Hide ${f.name}: not for me`} title="Not for me">
                      <Icon name="close" size={15} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
