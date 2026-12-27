import { Icon } from './Icon';
import { REMOTE_ON, cleanCode, deleteBackup, openBackup, showCode, startBackup, useBackupCode } from '../lib/remote';
import { FilePick } from './FilePick';
import { useState } from 'react';
import { findPlace, weatherAvailable, type Place } from '../lib/weather';
import type { State } from '../lib/store';
import { IS_ARTIFACT } from '../lib/platform';
import { IS_NATIVE } from '../lib/native';
import { STARTER_WARDROBE } from '../lib/data';
import { OutfitBoard } from './OutfitBoard';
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

export function ConsentDialog({ onChoose, provider }: { onChoose: (ok: boolean) => void; provider: 'anthropic' | 'google' }) {
  return (
    <div className="consent">
      <h2>Allow AI features?</h2>
      <p>To style you, read photos of your clothes, find new pieces and render try-ons, Hanger sends some of your data to AI services:</p>
      <ul>
        <li>
          <b>What’s sent:</b> the list of your clothes (names, types, colors), questions you ask the stylist, and only the photos you choose to analyze or try on.
        </li>
        <li>
          <b>Who receives it:</b> {provider === 'google' ? 'Google (Gemini) for the stylist and photo reading. Google may use what is sent, and people there may read it, to improve its products' : 'Anthropic (Claude) for the stylist, photo reading and web finds'}; FASHN for photoreal try-on, if it’s set up.
        </li>
        <li>
          <b>Not sent:</b> your name, contacts or location. Nothing is used for ads or tracking.
        </li>
      </ul>
      <p className="muted tiny">
        You can turn this off any time in Settings.{' '}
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

const FIRST_LOOK = ['own-denim-jacket', 'own-white-tee', 'own-chinos', 'own-white-sneakers', 'own-beanie'].flatMap((id) => STARTER_WARDROBE.find((i) => i.id === id) ?? []);

/** One screen: what it does, and the two ways in. */
export function Welcome({ onDone }: { onDone: (start: 'own' | 'sample') => void }) {
  return (
    <div className="welcome">
      <div aria-hidden>
        <OutfitBoard stage items={FIRST_LOOK} />
      </div>
      <h2>Never wonder what to wear</h2>
      <p>Add the clothes you own. Hanger puts the outfits together.</p>
      <div className="welcome-actions">
        <button className="btn primary" onClick={() => onDone('own')}>
          Add my clothes
        </button>
        <button className="btn ghost" onClick={() => onDone('sample')}>
          Try it with sample clothes
        </button>
      </div>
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
  provider: 'anthropic' | 'google';
  onShowWelcome: () => void;
  onRestore: (file: File) => void;
  /** Whether this copy of the app has an AI connected; without one there is nothing to allow. */
  hasAi: boolean;
  restorePending?: { count: number; confirm: () => void; cancel: () => void };
  /** Where the wardrobe is actually saved right now. */
  cloud?: string;
}

/** One sentence about where your wardrobe lives, used by Settings and the Closet so they never disagree. */
export function storageText(cloud?: string): string {
  if (IS_ARTIFACT) return cloud === 'off' || cloud === 'error' ? 'Saved in this browser only.' : 'Saved privately to your account.';
  if (cloud && cloud !== 'off') return cloud === 'error' ? 'Saved here. The online backup can’t be reached right now.' : 'Saved here and backed up online.';
  return IS_NATIVE ? 'Saved only on this phone.' : 'Saved only in this browser.';
}

export function Settings({ state, onTheme, onPlace, onConsent, onBackup, onDeleteAll, onShowWelcome, onCurrency, onShopNudges, cloud, onRestore, restorePending, provider, hasAi }: SettingsProps) {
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
        <label className="switch">
          <input type="checkbox" role="switch" checked={state.shopNudges !== false} onChange={(e) => onShopNudges(e.target.checked)} />
          <span />
          Shopping suggestions
        </label>
        <p className="muted tiny">Turn off to only see ways to wear what you own.</p>
      </section>

      {weatherAvailable && <WeatherSetting place={state.weatherPlace} onPlace={onPlace} />}

      {!IS_ARTIFACT && (hasAi || state.aiConsent === 'granted') && (
        <section>
          <h3>AI features</h3>
          <label className="switch">
            <input type="checkbox" checked={state.aiConsent === 'granted'} onChange={(e) => onConsent(e.target.checked ? 'granted' : 'denied')} />
            <span />
            Allow AI
          </label>
          <p className="muted tiny">Sends your clothing list, questions and the photos you choose to {provider === 'google' ? 'Google, which may use them to improve its products' : 'Anthropic'} (and FASHN for AI try-on).</p>
        </section>
      )}

      <section>
        <h3>Your data</h3>
        <p className="muted tiny">
          {storageText(cloud)}
        </p>
        {REMOTE_ON && <OnlineBackup />}
        {restorePending && (
          <div className="restore-ask" role="alert">
            <p>Replace your closet with this copy? It has {restorePending.count} {restorePending.count === 1 ? 'piece' : 'pieces'}.</p>
            <div className="actions">
              <button className="btn primary small" onClick={restorePending.confirm}>
                Yes, restore it
              </button>
              <button className="btn ghost small" onClick={restorePending.cancel}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <div className="actions">
          <button className="btn ghost small" onClick={onBackup}>
            Save a copy
          </button>
          <FilePick className="btn ghost small" accept="application/json,.json" onFiles={(f) => onRestore(f[0])}>
            Open a copy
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

      <details className="more-details">
        <summary>
          <span>About Hanger</span>
          <Icon name="chevronDown" size={16} />
        </summary>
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
      </details>
    </div>
  );
}

/** Turns the online backup on, shows its code, and opens a closet from another phone. */
function OnlineBackup() {
  const code = useBackupCode();
  const [text, setText] = useState('');
  const [entering, setEntering] = useState(false);
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stopping, setStopping] = useState(false);

  async function open(e: React.FormEvent) {
    e.preventDefault();
    const c = cleanCode(text);
    if (!c) return setNote('A backup code has 20 letters and numbers.');
    setBusy(true);
    setNote(undefined);
    try {
      if (await openBackup(c)) setEntering(false);
      else setNote('No closet found for that code.');
    } catch {
      setNote('Couldn’t reach the backup. Check your connection.');
    }
    setBusy(false);
  }

  if (code)
    return (
      <div className="backup">
        <p className="muted tiny">Your backup code. Keep it private: anyone who has it can open and change your closet. Without it, a lost phone can’t be restored.</p>
        <button
          className="backup-code mono"
          aria-label="Copy your backup code"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(showCode(code));
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            } catch {
              /* it can still be read and typed */
            }
          }}
        >
          {showCode(code)}
          <small>{copied ? 'Copied' : 'Tap to copy'}</small>
        </button>
        <button
          className="link"
          disabled={busy}
          onClick={async () => {
            if (!stopping) return setStopping(true);
            setBusy(true);
            await deleteBackup().catch(() => setNote('Couldn’t reach the backup. Try again later.'));
            setBusy(false);
            setStopping(false);
          }}
        >
          {stopping ? 'Tap again to delete the online copy' : 'Turn off online backup'}
        </button>
        {note && <p className="error">{note}</p>}
      </div>
    );
  return (
    <div className="backup">
      <div className="actions">
        <button className="btn primary small" onClick={startBackup}>
          Back up online
        </button>
        <button className="btn ghost small" aria-expanded={entering} onClick={() => setEntering(!entering)}>
          I have a code
        </button>
      </div>
      <p className="muted tiny">Free, no account. Your clothes and photos are stored on Hanger’s server under a private code.</p>
      {entering && (
        <form className="place-form" onSubmit={open}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Backup code" aria-label="Backup code" autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          <button className="btn ghost small" disabled={busy}>
            {busy ? 'Opening…' : 'Open'}
          </button>
        </form>
      )}
      {entering && <p className="muted tiny">This replaces the closet on this device.</p>}
      {note && <p className="error">{note}</p>}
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
