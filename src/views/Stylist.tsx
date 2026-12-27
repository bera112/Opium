import { useMemo, useState } from 'react';
import { price } from '../lib/money';
import type { Item, SavedOutfit, StyleProfile } from '../types';
import { askStylist, NotConfigured } from '../lib/ai';
import { localStyleProfile } from '../lib/style';
import { processPhoto } from '../lib/image';
import { scoreOutfit, sortBySlot } from '../lib/outfits';
import { OutfitCard } from '../components/OutfitCard';
import { onRails, StoredArt } from '../components/Rails';
import { Icon } from '../components/Icon';
import { FilePick } from '../components/FilePick';

interface Props {
  wardrobe: Item[];
  wishlist: Item[];
  saved: SavedOutfit[];
  catalog: Item[];
  owned: Set<string>;
  wished: Set<string>;
  style?: StyleProfile;
  aiAvailable: boolean;
  /** Shopping ideas can be turned off in Settings. */
  shopping: boolean;
  lookup: (id: string) => Item | undefined;
  onStyle: (s: StyleProfile) => void;
  onOpen: (item: Item) => void;
  onToggleWish: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  onSaveOutfit: (items: Item[], score: number, reasons: string[]) => void;
  onBack: () => void;
}

/** What your clothes say about you: a name, the colors, looks to try and what would fit in. */
export function Stylist(p: Props) {
  const { wardrobe, wishlist, saved, catalog, owned, lookup } = p;
  const [inspo, setInspo] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const local = useMemo(() => localStyleProfile(wardrobe, wishlist, saved, catalog, lookup), [wardrobe, wishlist, saved, catalog, lookup]);
  // Show the last AI analysis if there is one; otherwise the live on-device profile.
  const read = p.style?.source === 'ai' ? p.style : undefined;
  const profile = read ?? local;

  async function analyze() {
    setBusy(true);
    setError(undefined);
    try {
      p.onStyle(await askStylist({ wardrobe, catalog: catalog.filter((c) => !owned.has(c.id)), wishlist, saved, note: '', inspiration: inspo }));
      setInspo([]);
    } catch (e) {
      setError(e instanceof NotConfigured ? 'That needs the AI, which isn’t on in this version yet.' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addInspo(files: File[] | FileList | null) {
    const next = [...inspo];
    for (const f of Array.from(files ?? []).slice(0, 4 - inspo.length)) next.push((await processPhoto(f, 768)).dataUrl);
    setInspo(next);
  }

  const picks = p.shopping ? profile.recommendations.map((r) => lookup(r.itemId)).filter((i): i is Item => !!i && !owned.has(i.id)).slice(0, 4) : [];
  // Looks from clothes they own come first; this isn't a shop window.
  const looks = profile.outfits
    .map((o) => ({ ...o, items: sortBySlot(o.itemIds.map(lookup).filter((i): i is Item => !!i)) }))
    .filter((o) => o.items.length >= 2 && (p.shopping || o.items.every((i) => owned.has(i.id))))
    .slice(0, 3);

  return (
    <div className="page your-style">
      <div className="ideas-head">
        <button className="inline-link" onClick={p.onBack}>
          <Icon name="arrowLeft" size={16} /> Back
        </button>
      </div>
      <h1>{profile.styleName}</h1>
      <p>{profile.summary}</p>
      <div className="style-dots" role="img" aria-label={`Your colors: ${profile.palette.map((c) => c.name.toLowerCase()).join(', ')}`}>
        {profile.palette.map((c) => (
          <i key={c.hex + c.name} style={{ background: c.hex }} />
        ))}
      </div>

      {looks.length > 0 && (
        <div className="outfit-grid">
          {looks.map((o) => (
            <OutfitCard key={o.title} items={o.items} owned={owned} title={<span>{o.title}</span>} onLook={() => p.onTryOn(o.items)} onSave={() => { const s = scoreOutfit(o.items); p.onSaveOutfit(o.items, s.score, s.reasons); }} />
          ))}
        </div>
      )}

      {picks.length > 0 && (
        <>
          <h2>Would fit right in</h2>
          <div className="item-grid shop stage">
            {onRails(picks, 2, (i) => (
              <div key={i.id} className="item-card shop-card">
                <button className="card-hit" onClick={() => p.onOpen(i)} aria-label={`Open ${i.name}`} />
                <button className={`heart-btn ${p.wished.has(i.id) ? 'on' : ''}`} onClick={() => p.onToggleWish(i)} aria-label={p.wished.has(i.id) ? `Remove ${i.name} from wishlist` : `Add ${i.name} to wishlist`} aria-pressed={p.wished.has(i.id)}>
                  <Icon name="heart" size={17} filled={p.wished.has(i.id)} />
                </button>
                <StoredArt item={i} />
                <span className="name">{i.name}</span>
                <span className="sub">{i.price != null ? (i.store ? price(i) : `~${price(i)}`) : i.store}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {p.aiAvailable && (
        <section className="style-read">
          <h2>Show me looks you love</h2>
          <div className="inspo">
            {inspo.map((src, i) => (
              <button key={src} className="inspo-thumb" onClick={() => setInspo(inspo.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`}>
                <img src={src} alt="" />
              </button>
            ))}
            {inspo.length < 4 && (
              <FilePick className="inspo-thumb add" accept="image/*" multiple onFiles={(f) => addInspo(f)} title="Add photos of looks you love">
                <Icon name="plus" size={18} />
              </FilePick>
            )}
          </div>
          <button className="btn primary" onClick={analyze} disabled={busy}>
            {busy ? 'Reading your style…' : read ? 'Read it again' : 'Read my style'}
          </button>
          {error && <p className="error">{error}</p>}
          {read && (
            <button className="inline-link" onClick={() => p.onStyle(local)}>
              Go back to the simple version
            </button>
          )}
        </section>
      )}
    </div>
  );
}
