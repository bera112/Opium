import { FilePick } from './FilePick';
import { useState } from 'react';
import { findPlace, weatherAvailable, type Place } from '../lib/weather';
import type { State } from '../lib/store';
import { IS_ARTIFACT } from '../lib/platform';
import { IS_NATIVE } from '../lib/native';
import { GarmentSvg } from './GarmentArt';
import { CURRENCIES, localCurrency } from '../lib/money';

const currencyName = (c: string) => {
  try {
    const name = new Intl.DisplayNames(undefined, { type: 'currency' }).of(c);
    return name && name !== c ? `${name} (${c})` : c;
  } catch {
    return c;
  }
};

export const VERSION = '1.0.0';
const SUPPORT_EMAIL = 'bera@cakirbay.com';
const PRIVACY_URL = './privacy.html';
const SUPPORT_URL = './support.html';

/* ---------------- AI consent (App Store 5.1.2(i)) ---------------- */

export function ConsentDialog({ onChoose }: { onChoose: (ok: boolean) => void }) {
  return (
    <div className="consent">
      <h2>Allow AI features?</h2>
      <p>To style you, read photos of your clothes, find new pieces and render try-ons, Hanger sends some of your data to AI services:</p>
      <ul>
        <li>
          <b>What’s sent:</b> the list of your clothes (names, types, colors), questions you ask the stylist, and only the photos you choose to analyze or try on.
        </li>
        <li>
          <b>Who receives it:</b> Anthropic (Claude) for the stylist, photo reading and web finds; FASHN for photoreal try-on, if it’s set up.
        </li>
        <li>
          <b>Not sent:</b> your name, contacts or location. Nothing is used for ads or tracking.
        </li>
      </ul>
      <p className="muted tiny">
        Everything else stays on your device. You can turn this off any time in Settings.{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
          Privacy policy
        </a>
      </p>
      <div className="form-actions">
        <button className="btn ghost" onClick={() => onChoose(false)}>
          Not now
        </button>
        <button className="btn primary" onClick={() => onChoose(true)}>
          Allow
        </button>
      </div>
    </div>
  );
}

/* ---------------- Welcome ---------------- */

const SLIDES = [
  {
    title: 'Your own AI stylist',
    text: 'Ask Hanger anything about your clothes: what to wear today, what goes with your new jeans, what to pack for Lisbon. It answers with real outfits from your closet.',
    art: ['shirt', 'jeans', 'sneakers'] as const,
    colors: ['#a9c4e0', '#2f4060', '#f2f2ee'],
  },
  {
    title: 'It knows your closet',
    text: 'Snap each piece once and Hanger cuts it out and learns it. Send a photo of anything and it tells you how to wear it, or tries it on you.',
    art: ['coat', 'knit', 'boots'] as const,
    colors: ['#b98a55', '#9a9a9a', '#6b4426'],
  },
  {
    title: 'It shops like you',
    text: 'Hanger learns your taste from what you wear, save and skip, then finds pieces that add the most new outfits to what you already own.',
    art: ['jacket', 'trousers', 'bag'] as const,
    colors: ['#b4532a', '#cdb894', '#a8743f'],
  },
];

export function Welcome({ onDone }: { onDone: (start: 'own' | 'sample') => void }) {
  const [n, setN] = useState(0);
  const s = SLIDES[n];
  const last = n === SLIDES.length - 1;
  return (
    <div className="welcome">
      <div className="welcome-art" aria-hidden>
        {s.art.map((shape, i) => (
          <span key={shape + n} style={{ animationDelay: `${i * 70}ms` }}>
            <GarmentSvg shape={shape} color={s.colors[i]} />
          </span>
        ))}
      </div>
      <h2>{s.title}</h2>
      <p>{s.text}</p>
      <div className="dots" role="tablist" aria-label="Introduction">
        {SLIDES.map((_, i) => (
          <button key={i} className={i === n ? 'on' : ''} aria-label={`Step ${i + 1}`} aria-selected={i === n} role="tab" onClick={() => setN(i)} />
        ))}
      </div>
      {last ? (
        <div className="welcome-actions">
          <button className="btn primary" onClick={() => onDone('own')}>
            Add my clothes
          </button>
          <button className="btn ghost" onClick={() => onDone('sample')}>
            Explore with a sample closet
          </button>
        </div>
      ) : (
        <div className="welcome-actions">
          <button className="btn primary" onClick={() => setN(n + 1)}>
            Next
          </button>
          <button className="link muted-link" onClick={() => onDone('sample')}>
            Skip
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Settings ---------------- */

interface SettingsProps {
  state: State;
  onCurrency: (c: string) => void;
  onShopNudges: (on: boolean) => void;
  onTheme: (t: 'system' | 'light' | 'dark') => void;
  onPlace: (p: Place | undefined) => void;
  onConsent: (v: 'granted' | 'denied') => void;
  onBackup: () => void;
  onDeleteAll: () => void;
  onShowWelcome: () => void;
  onRestore: (file: File) => void;
  restorePending?: { count: number; confirm: () => void; cancel: () => void };
  /** Where the wardrobe is actually saved right now. */
  cloud?: string;
}

/** One sentence about where your wardrobe lives, used by Settings and the Closet so they never disagree. */
export function storageText(cloud?: string): string {
  if (cloud === 'synced' || cloud === 'saving' || cloud === 'loading') return IS_ARTIFACT ? 'Your wardrobe is saved privately to your account.' : 'Your wardrobe is saved privately to Hanger’s cloud, linked to this browser. Back it up to move it to another device.';
  return IS_NATIVE ? 'Your wardrobe and photos are stored only on this device. Back them up to move to a new phone.' : 'Your wardrobe is saved on this device, in this browser. Back it up to move it.';
}

export function Settings({ state, onTheme, onPlace, onConsent, onBackup, onDeleteAll, onShowWelcome, onCurrency, onShopNudges, cloud, onRestore, restorePending }: SettingsProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const theme = state.theme ?? 'dark';
  return (
    <div className="settings">
      <h2>Settings</h2>

      <section>
        <h3>Appearance</h3>
        <div className="seg">
          {(['dark', 'light', 'system'] as const).map((t) => (
            <button key={t} className={theme === t ? 'on' : ''} aria-pressed={theme === t} onClick={() => onTheme(t)}>
              {t === 'system' ? 'Automatic' : t === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3>Money</h3>
        <label className="inline-field">
          Currency
          <select value={state.currency ?? localCurrency()} onChange={(e) => onCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {currencyName(c)}
              </option>
            ))}
          </select>
        </label>
        <p className="muted tiny">Used for prices you enter and for typical prices in Shop (shown with ~, approximate).</p>
        <label className="switch">
          <input type="checkbox" role="switch" checked={state.shopNudges !== false} onChange={(e) => onShopNudges(e.target.checked)} />
          <span />
          Shopping suggestions
        </label>
        <p className="muted tiny">Turn off to buy less. The stylist and Closet then suggest new ways to wear what you own instead of things to buy.</p>
      </section>

      {weatherAvailable && <WeatherSetting place={state.weatherPlace} onPlace={onPlace} />}

      {!IS_ARTIFACT && (
        <section>
          <h3>AI features</h3>
          <label className="switch">
            <input type="checkbox" checked={state.aiConsent === 'granted'} onChange={(e) => onConsent(e.target.checked ? 'granted' : 'denied')} />
            <span />
            Allow the stylist, photo reading, web finds and AI try-on
          </label>
          <p className="muted tiny">When on, your clothing list, questions and the photos you choose are sent to Anthropic (and FASHN for AI try-on). When off, everything stays on this device.</p>
        </section>
      )}

      <section>
        <h3>Your data</h3>
        <p className="muted tiny">
          {storageText(cloud)}
        </p>
        {restorePending && (
          <p className="restore-ask">
            Replace your wardrobe with the backup ({restorePending.count} pieces)?{' '}
            <button className="link" onClick={restorePending.confirm}>
              Yes, restore it
            </button>{' '}
            <button className="link muted-link" onClick={restorePending.cancel}>
              Cancel
            </button>
          </p>
        )}
        <div className="actions">
          <button className="btn ghost small" onClick={onBackup}>
            Back up to a file
          </button>
          <FilePick className="btn ghost small" accept="application/json,.json" onFiles={(f) => onRestore(f[0])}>
            Restore a backup
          </FilePick>
          {confirmDelete ? (
            <button className="btn primary small danger-solid" onClick={() => (setConfirmDelete(false), onDeleteAll())}>
              Tap again to delete everything
            </button>
          ) : (
            <button className="btn ghost small danger" onClick={() => setConfirmDelete(true)}>
              Delete all my data
            </button>
          )}
        </div>
      </section>

      <section>
        <h3>About</h3>
        <ul className="about">
          <li>
            <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
              Privacy policy
            </a>
          </li>
          <li>
            <a href={SUPPORT_URL} target="_blank" rel="noreferrer">
              Help & support
            </a>
          </li>
          <li>
            Contact: <span className="mono">{SUPPORT_EMAIL}</span>
          </li>
          <li>
            <button className="link" onClick={onShowWelcome}>
              Show the introduction again
            </button>
          </li>
          <li>
            <a href={`${SUPPORT_URL}#licenses`} target="_blank" rel="noreferrer">
              Open-source licenses
            </a>
          </li>
        </ul>
        <p className="muted tiny">
          Hanger {VERSION}
          {IS_NATIVE ? ' for iOS' : ''}. Match scores are suggestions, not rules.
        </p>
      </section>
    </div>
  );
}

function WeatherSetting({ place, onPlace }: { place?: Place; onPlace: (p: Place | undefined) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [error, setError] = useState<string>();
  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setError(undefined);
    try {
      const r = await findPlace(q.trim());
      setResults(r);
      if (!r.length) setError('No place found with that name.');
    } catch {
      setError('Couldn’t look that up. Check your connection.');
    }
  }
  return (
    <section>
      <h3>Weather</h3>
      {place ? (
        <p className="place-now">
          Outfits follow the weather in <b>{place.name}</b>.{' '}
          <button className="link small" onClick={() => onPlace(undefined)}>
            Remove
          </button>
        </p>
      ) : (
        <p className="muted tiny">Add your city and today’s outfit takes the forecast into account. Only the city is used, never your location.</p>
      )}
      <form className="place-form" onSubmit={search}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={place ? 'Change city' : 'City, e.g. Istanbul'} aria-label="City" />
        <button className="btn ghost small">Search</button>
      </form>
      {error && <p className="error">{error}</p>}
      {results && results.length > 0 && (
        <ul className="place-results">
          {results.map((r) => (
            <li key={`${r.lat},${r.lon}`}>
              <button
                className="link"
                onClick={() => {
                  onPlace(r);
                  setResults(null);
                  setQ('');
                }}
              >
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
