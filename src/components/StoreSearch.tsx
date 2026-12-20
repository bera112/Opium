import { SkeletonCards } from './Skeleton';
import { useMemo, useState } from 'react';
import type { FindsSettings, Item } from '../types';
import { searchStores, NotConfigured } from '../lib/ai';
import { processPhoto } from '../lib/image';
import { matchStats } from '../lib/outfits';
import { price } from '../lib/money';
import { IS_ARTIFACT } from '../lib/platform';
import { FilePick } from './FilePick';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';
import { shopClicked, shopLink } from '../lib/buy';

interface Props {
  /** 'shop': results go to the wishlist. 'own': you already have it and want it in your closet. */
  mode: 'shop' | 'own';
  wardrobe: Item[];
  settings: FindsSettings;
  available: boolean;
  wished: Set<string>;
  owned: Set<string>;
  onToggleWish: (item: Item) => void;
  onOwn: (item: Item) => Promise<void> | void;
}

/**
 * Search stores by words, or by a photo or screenshot (like a visual search): the results
 * are real products with the store's own photos, ready to save or add to your closet.
 */
export function StoreSearch(p: Props) {
  const [query, setQuery] = useState('');
  const [photo, setPhoto] = useState<string>();
  const [results, setResults] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState<string>();
  const stats = useMemo(() => new Map((results ?? []).map((f) => [f.id, matchStats(f, p.wardrobe)])), [results, p.wardrobe]);

  async function run(q: string, img?: string) {
    if (!q.trim() && !img) return;
    setBusy(true);
    setError(undefined);
    setResults(null);
    try {
      setResults(await searchStores({ query: q, photo: img, wardrobe: p.wardrobe, settings: p.settings }));
    } catch (e) {
      setError(e instanceof NotConfigured ? 'Store search isn’t connected yet. It needs the Hanger server.' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto(files: File[]) {
    try {
      const { dataUrl } = await processPhoto(files[0], 1100);
      setPhoto(dataUrl);
      run(query, dataUrl);
    } catch {
      setError('That photo couldn’t be opened. Try another one.');
    }
  }

  const exact = results?.filter((r) => r.match === 'exact') ?? [];
  const similar = results?.filter((r) => r.match !== 'exact') ?? [];

  const card = (f: Item) => {
    const s = stats.get(f.id)!;
    const have = p.owned.has(f.id);
    return (
      <article key={f.id} className="find">
        <a className="find-art" href={shopLink(f).href} onClick={() => shopClicked(f)} target="_blank" rel="noreferrer noopener sponsored" aria-label={`${f.name} at ${f.store} (opens the store)`}>
          <ItemArt item={f} />
          {f.match === 'exact' && <span className="ribbon">Exact match</span>}
        </a>
        {p.mode === 'shop' && (
          <button className={`heart-btn ${p.wished.has(f.id) ? 'on' : ''}`} onClick={() => p.onToggleWish(f)} aria-label={p.wished.has(f.id) ? `Remove ${f.name} from wishlist` : `Save ${f.name} to wishlist`} aria-pressed={p.wished.has(f.id)}>
            <Icon name="heart" size={17} filled={p.wished.has(f.id)} />
          </button>
        )}
        <div className="find-body">
          <b>{f.name}</b>
          <span className="sub">
            {f.store}
            {f.price != null && <> · {price(f)}</>}
          </span>
          {f.why && <p>{f.why}</p>}
          {p.mode === 'shop' && (
            <span className={`match ${s.partners >= 6 ? 'hi' : s.partners >= 3 ? 'mid' : 'lo'}`}>{s.outfits ? `Adds ${s.outfits} outfits with ${s.partners} of your pieces` : 'Hard to style with your clothes yet'}</span>
          )}
          <div className="actions">
            {p.mode === 'own' ? (
              <button
                className="btn primary small"
                disabled={have || adding === f.id}
                onClick={async () => {
                  setAdding(f.id);
                  try {
                    await p.onOwn(f);
                  } finally {
                    setAdding(undefined);
                  }
                }}
              >
                {have ? (
                  <>
                    <Icon name="check" size={15} /> In your closet
                  </>
                ) : adding === f.id ? (
                  'Adding…'
                ) : (
                  'Add to closet'
                )}
              </button>
            ) : (
              <button className={`btn small ${p.wished.has(f.id) ? 'ghost' : 'primary'}`} onClick={() => p.onToggleWish(f)} aria-pressed={p.wished.has(f.id)}>
                {p.wished.has(f.id) ? 'Saved' : 'Save'}
              </button>
            )}
            {f.url && (
              <a className="btn ghost small" href={shopLink(f).href} onClick={() => shopClicked(f)} target="_blank" rel="noreferrer noopener sponsored">
                Store <Icon name="external" size={14} />
              </a>
            )}
          </div>
          {p.mode === 'shop' && (
            <button className="link small own-link" disabled={have || adding === f.id} onClick={async () => (setAdding(f.id), await p.onOwn(f), setAdding(undefined))}>
              {have ? 'In your closet' : adding === f.id ? 'Adding…' : 'I already own this'}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <section className="store-search" aria-label="Search stores">
      {p.mode === 'own' ? (
        <div className="lens-intro">
          <h2>Find it online</h2>
          <p className="muted">Take a photo of the piece or use a screenshot from a store or social media. Hanger finds the product and adds it with the store’s own photo.</p>
        </div>
      ) : (
        <h3 className="search-title">Search stores</h3>
      )}
      <form
        className="search-row"
        onSubmit={(e) => {
          e.preventDefault();
          run(query, photo);
        }}
      >
        <span className="search-field">
          <Icon name="search" size={17} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={p.mode === 'own' ? 'Or type it, e.g. Levi’s 501 black jeans' : 'e.g. black leather loafers under $120'}
            aria-label="What are you looking for?"
            enterKeyHint="search"
            disabled={!p.available}
          />
        </span>
        <button className="btn primary" disabled={!p.available || busy || (!query.trim() && !photo)}>
          Search
        </button>
      </form>
      <div className="lens-row">
        <FilePick className={`btn ${p.mode === 'own' ? 'primary' : 'ghost'} lens-btn`} accept="image/*" onFiles={pickPhoto}>
          <Icon name="camera" size={17} /> {photo ? 'Use a different photo' : 'Search with a photo or screenshot'}
        </FilePick>
        {photo && (
          <span className="lens-thumb">
            <img src={photo} alt="Your photo" />
            <button className="btn ghost small icon-only" onClick={() => (setPhoto(undefined), setResults(null))} aria-label="Remove photo" title="Remove photo">
              <Icon name="close" size={14} />
            </button>
          </span>
        )}
      </div>
      {!p.available && p.mode === 'own' && (
        <p className="note">
          {IS_ARTIFACT
            ? 'Store search is in the Hanger iPhone and web app. In this preview, look through Shop ideas instead.'
            : 'Searching stores isn’t connected in this version yet.'}
        </p>
      )}

      {busy && (
        <div className="search-busy" role="status">
          <span className="spinner" aria-hidden="true" />
          {photo ? 'Looking at your photo and searching stores… this can take up to a minute.' : 'Searching stores… this can take up to a minute.'}
        </div>
      )}
      {busy && <SkeletonCards n={4} label="Searching stores" />}
      {error && <p className="error">{error}</p>}
      {results && !results.length && <p className="muted">Nothing found. Try other words or a clearer photo.</p>}
      {results && results.length > 0 && (
        <>
          {exact.length > 0 && (
            <>
              <h4 className="results-head">{exact.length === 1 ? 'The exact piece' : 'Exact matches'}</h4>
              <div className="find-grid">{exact.map(card)}</div>
            </>
          )}
          {similar.length > 0 && (
            <>
              <h4 className="results-head">{photo ? (exact.length ? 'Look-alikes' : 'Closest matches') : `${similar.length} results`}</h4>
              <div className="find-grid">{similar.map(card)}</div>
            </>
          )}
        </>
      )}
    </section>
  );
}
