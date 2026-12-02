import { price } from '../lib/money';
import { useEffect, useMemo, useState } from 'react';
import type { Item, SavedOutfit, StyleProfile } from '../types';
import { askStylist, NotConfigured } from '../lib/ai';
import { localStyleProfile } from '../lib/style';
import { processPhoto } from '../lib/image';
import { scoreOutfit, sortBySlot } from '../lib/outfits';
import { ItemArt } from '../components/GarmentArt';
import { OutfitCard } from '../components/OutfitCard';
import { Icon } from '../components/Icon';
import { FilePick } from '../components/FilePick';
import { PageHead } from '../components/PageHead';
import { StylistChat } from '../components/StylistChat';
import { IS_ARTIFACT } from '../lib/platform';

interface Props {
  wardrobe: Item[];
  wishlist: Item[];
  saved: SavedOutfit[];
  catalog: Item[];
  owned: Set<string>;
  wished: Set<string>;
  style?: StyleProfile;
  aiAvailable: boolean;
  lookup: (id: string) => Item | undefined;
  onStyle: (s: StyleProfile) => void;
  onOpen: (item: Item) => void;
  onToggleWish: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  onSaveOutfit: (items: Item[], score: number, reasons: string[]) => void;
}

export function Stylist(p: Props) {
  const { wardrobe, wishlist, saved, catalog, owned, lookup } = p;
  const [note, setNote] = useState('');
  const [inspo, setInspo] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const local = useMemo(() => localStyleProfile(wardrobe, wishlist, saved, catalog, lookup), [wardrobe, wishlist, saved, catalog, lookup]);
  // Show the last AI analysis if there is one; otherwise the live on-device profile.
  const profile = p.style?.source === 'ai' ? p.style : local;

  useEffect(() => {
    setError(undefined);
  }, [note, inspo]);

  async function analyze() {
    setBusy(true);
    setError(undefined);
    try {
      p.onStyle(await askStylist({ wardrobe, catalog: catalog.filter((c) => !owned.has(c.id)), wishlist, saved, note, inspiration: inspo }));
    } catch (e) {
      setError(
        e instanceof NotConfigured
          ? 'The AI stylist isn’t available in this version yet. The style profile here is worked out on your phone from your clothes.'
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }

  async function addInspo(files: File[] | FileList | null) {
    if (!files) return;
    const next = [...inspo];
    for (const f of Array.from(files).slice(0, 4 - inspo.length)) next.push((await processPhoto(f, 768)).dataUrl);
    setInspo(next);
  }

  const recs = profile.recommendations.map((r) => ({ ...r, item: lookup(r.itemId) })).filter((r): r is typeof r & { item: Item } => !!r.item && !owned.has(r.item.id));
  const outfits = profile.outfits
    .map((o) => {
      const items = sortBySlot(o.itemIds.map(lookup).filter((i): i is Item => !!i));
      return { ...o, items, ...scoreOutfit(items) };
    })
    .filter((o) => o.items.length >= 2);

  return (
    <div className="stylist">
      <PageHead
        title="Stylist"
        sub={profile.source === 'ai' ? `Your AI style read from ${new Date(profile.createdAt).toLocaleDateString()}.` : 'Your style, learned from what you own, save and wishlist.'}
      />
      <section className="style-card">
        <div className="style-main">
          <h2>{profile.styleName}</h2>
          <p>{profile.summary}</p>
          <div className="chips static">
            {profile.keywords.map((k) => (
              <span key={k} className="chip">
                {k}
              </span>
            ))}
          </div>
          <div className="palette">
            {profile.palette.map((c) => (
              <span key={c.hex + c.name} title={c.name}>
                <i style={{ background: c.hex }} />
                {c.name}
              </span>
            ))}
          </div>
        </div>
        <div className="style-ask">
          <h3>Ask the AI stylist</h3>
          <p className="muted tiny">It reads your wardrobe, saved outfits and wishlist{inspo.length ? ', plus your inspiration photos' : ''}.</p>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional: “I want to dress sharper for work”, “packing for Lisbon in May”…" rows={2} />
          <div className="inspo">
            {inspo.map((src, i) => (
              <button key={i} className="inspo-thumb" onClick={() => setInspo(inspo.filter((_, j) => j !== i))} title="Remove" aria-label={`Remove inspiration photo ${i + 1}`}>
                <img src={src} alt="" />
              </button>
            ))}
            {inspo.length < 4 && (
              <FilePick className="inspo-thumb add" accept="image/*" multiple onFiles={(f) => addInspo(f)} title="Add photos of looks you love">
                <Icon name="plus" size={18} />
                Looks you love
              </FilePick>
            )}
          </div>
          <button className="btn primary" onClick={analyze} disabled={busy}>
            <Icon name="sparkle" size={16} />
            {busy ? 'Studying your style…' : profile.source === 'ai' ? 'Analyze again' : 'Find my style'}
          </button>
          {!p.aiAvailable && !error && <p className="muted tiny">{IS_ARTIFACT ? 'Claude isn’t available in this view. Your style profile is worked out on your device.' : 'The AI stylist isn’t available in this version yet. Your style profile is worked out on your device.'}</p>}
          {p.aiAvailable && IS_ARTIFACT && !error && <p className="muted tiny">Uses your own Claude account; you’ll be asked to allow it the first time.</p>}
          {error && <p className="error">{error}</p>}
          {p.style?.source === 'ai' && (
            <button className="link small" onClick={() => p.onStyle(local)}>
              Show the on-device profile instead
            </button>
          )}
        </div>
      </section>

      <StylistChat
        wardrobe={wardrobe.filter((i) => !i.away)}
        catalog={catalog.filter((c) => !owned.has(c.id))}
        styleName={profile.styleName}
        available={p.aiAvailable}
        lookup={lookup}
        wished={p.wished}
        onOpen={p.onOpen}
        onTryOn={p.onTryOn}
        onSaveOutfit={p.onSaveOutfit}
        onToggleWish={p.onToggleWish}
      />
      <div className="section-head">
        <h3>Picked for you</h3>
      </div>
      <div className="rec-grid">
        {recs.map(({ item, reason }) => (
          <div key={item.id} className="rec">
            <button className="rec-art" onClick={() => p.onOpen(item)}>
              <ItemArt item={item} />
            </button>
            <div>
              <b>{item.name}</b>
              <span className="sub">
                {item.store ? `${item.store}${item.price != null ? ` · ${price(item)}` : ''}` : item.price != null ? `Typical price ~${price(item)}` : ''}
              </span>
              <p>{reason}</p>
              <div className="actions">
                <button className="btn ghost small" onClick={() => p.onTryOn([item])}>
                  Try on
                </button>
                <button className="btn ghost small" onClick={() => p.onToggleWish(item)}>
                  <Icon name="heart" size={15} filled={p.wished.has(item.id)} />
                  {p.wished.has(item.id) ? 'Saved' : 'Wishlist'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {outfits.length > 0 && (
        <>
          <div className="section-head">
            <h3>Outfit ideas</h3>
          </div>
          <div className="outfit-grid">
            {outfits.map((o) => (
              <OutfitCard
                key={o.title}
                items={o.items}
                score={o.score}
                reasons={[o.title]}
                owned={owned}
                onItemClick={p.onOpen}
                footer={
                  <div className="actions">
                    <p className="piece-names why">{o.why}</p>
                    <button className="btn primary small" onClick={() => p.onTryOn(o.items)}>
                      Try it on
                    </button>
                    <button className="btn ghost small" onClick={() => p.onSaveOutfit(o.items, o.score, o.reasons)}>
                      Save
                    </button>
                  </div>
                }
              />
            ))}
          </div>
        </>
      )}

      <div className="two-col">
        {profile.lookFor.length > 0 && (
          <section>
            <h3>Worth looking for</h3>
            <ul className="lookfor">
              {profile.lookFor.map((l) => (
                <li key={l.name}>
                  <a href={`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(l.name)}`} target="_blank" rel="noreferrer noopener">
                    {l.name} <Icon name="external" size={14} />
                  </a>
                  <span>{l.why}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3>Styling tips</h3>
          <ul className="tips">
            {profile.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
