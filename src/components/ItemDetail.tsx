import { price } from '../lib/money';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Item } from '../types';
import { currentSeason, generateOutfits, matchStats, plural, similarOwned, stillNeeds } from '../lib/outfits';
import { sits } from '../lib/board';
import { StoredArt } from './Rails';
import { OutfitCard } from './OutfitCard';
import { FilePick } from './FilePick';
import { Icon } from './Icon';
import { More } from './More';
import { commissionOn, shopClicked, shopLink } from '../lib/buy';

interface Props {
  item: Item;
  wardrobe: Item[];
  owned: Set<string>;
  wished: Set<string>;
  savedKeys: Set<string>;
  onWish: (item: Item) => void;
  onUnwish: (id: string) => void;
  onBuy: (item: Item) => void;
  onEdit: (item: Item) => void;
  onRemove: (item: Item) => void;
  onBuildAround: (item: Item) => void;
  onSaveOutfit: (items: Item[], score: number, reasons: string[]) => void;
  onTryOn: (items: Item[]) => void;
  onWore: (item: Item) => void;
  onAway: (item: Item, away: boolean) => void;
  /** Photos of more clothes, offered when there is nothing to wear this with yet. */
  onPhotos: (files: File[]) => void;
  /** Hide a store find for good. */
  onDismiss?: (item: Item) => void;
}

export function ItemDetail(p: Props) {
  const { item, wardrobe, owned, wished } = p;
  const isOwned = owned.has(item.id);
  const isWished = wished.has(item.id);
  const [seed, setSeed] = useState(1);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const find = useCallback(() => {
    const pool = wardrobe.filter((w) => w.id !== item.id);
    const now = generateOutfits(pool, { lock: [item], limit: 6, seed, season: currentSeason(), tries: 2500 });
    return now.length ? now : generateOutfits(pool, { lock: [item], limit: 6, seed, tries: 2500 });
  }, [item, wardrobe, seed]);
  // The piece comes forward first; the outfits below it follow once it has landed.
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setLanded(true), 380);
    return () => window.clearTimeout(t);
  }, []);
  const outfits = useMemo(() => (landed ? find() : undefined), [landed, find]);
  const styleIt = () => p.onTryOn((outfits ?? find())[0]?.items ?? [item]);
  const stats = useMemo(() => matchStats(item, wardrobe), [item, wardrobe]);
  const similar = useMemo(() => (isOwned ? [] : similarOwned(item, wardrobe)), [item, wardrobe, isOwned]);
  // One plain sentence instead of scores, boxes and verdicts.
  const need = stillNeeds([...wardrobe, item]);
  const line = isOwned && need
    ? `Add ${need}, and it starts making outfits.`
    : isOwned
    ? [item.worn ? `Worn ${plural(item.worn, 'time')}` : 'Not worn yet', stats.partners ? `goes with ${plural(stats.partners, 'piece')} you own` : 'nothing to pair it with yet'].join(', ') + '.'
    : similar.length
      ? `You already own something like it: ${similar[0].name.toLowerCase()}.`
      : stats.partners
        ? `Goes with ${plural(stats.partners, 'piece')} you own.`
        : 'Nothing you own goes with it yet.';

  return (
    <div className="detail">
      <div className="detail-head">
        <div className="art-glow" style={{ '--c': item.color } as React.CSSProperties}>
          <span className="art-rings" aria-hidden="true">
            <i />
            <i />
          </span>
          <i className={sits(item) ? 'shelf' : 'rod'} aria-hidden="true" />
          <StoredArt item={item} className="big" />
        </div>
        <div>
          <h2>{item.name}</h2>
          <p className="meta">
            {[item.price != null ? (item.id.startsWith('shop-') ? `~${price(item)}` : price(item)) : undefined, item.store ?? item.brand].filter(Boolean).join(' · ')}
          </p>
          <p className="detail-line">{line}</p>
          {!isOwned && item.why && <p className="detail-line">{item.why}</p>}
          <div className="actions">
            {isOwned ? (
              <>
                {need ? (
                  <FilePick className="btn primary" accept="image/*" multiple onFiles={p.onPhotos}>
                    <Icon name="camera" size={16} /> Add photos
                  </FilePick>
                ) : (
                  <button className="btn primary" onClick={styleIt}>
                    Style it
                  </button>
                )}
                <More
                  label="More options"
                  items={[
                    { label: 'Wore it today', icon: 'check', run: () => p.onWore(item) },
                    { label: item.away ? 'It’s clean again' : 'In the laundry', icon: 'undo', run: () => p.onAway(item, !item.away) },
                    ...(need ? [] : [{ label: 'Outfits around it', icon: 'layers' as const, run: () => p.onBuildAround(item) }]),
                    { label: 'Edit details', icon: 'edit', run: () => p.onEdit(item) },
                    { label: 'Remove from closet', icon: 'trash', run: () => setConfirmRemove(true) },
                  ]}
                />
              </>
            ) : (
              <>
                <a className="btn primary" href={shopLink(item).href} target="_blank" rel="noreferrer noopener sponsored" onClick={() => shopClicked(item)}>
                  {item.url || item.buy ? `Shop at ${item.store ?? 'the store'}` : 'Find it in stores'} <Icon name="external" size={15} />
                </a>
                <button className={`icon-btn heart-toggle ${isWished ? 'on' : ''}`} aria-pressed={isWished} aria-label={isWished ? 'On your wishlist' : 'Add to wishlist'} title="Wishlist" onClick={() => (isWished ? p.onUnwish(item.id) : p.onWish(item))}>
                  <Icon name="heart" filled={isWished} size={18} />
                </button>
                <More
                  label="More options"
                  items={[
                    { label: 'Style it', icon: 'person', run: styleIt },
                    { label: 'I bought it', icon: 'check', run: () => p.onBuy(item) },
                    ...(item.id.startsWith('find-') ? [{ label: 'Edit details', icon: 'edit' as const, run: () => p.onEdit(item) }] : []),
                    ...(p.onDismiss ? [{ label: 'Not for me', icon: 'close' as const, run: () => p.onDismiss!(item) }] : []),
                  ]}
                />
              </>
            )}
          </div>
          {confirmRemove && (
            <p className="confirm-line">
              Remove {item.name.toLowerCase()} from your closet?{' '}
              <button className="link danger-link" onClick={() => p.onRemove(item)}>
                Remove
              </button>{' '}
              <button className="link muted-link" onClick={() => setConfirmRemove(false)}>
                Cancel
              </button>
            </p>
          )}
        </div>
      </div>

      {!need && <div className="section-head">
        <h3>Wear it with</h3>
        {(outfits?.length ?? 0) > 1 && (
          <button className="icon-btn" onClick={() => setSeed((s) => s + 1)} aria-label="Show other outfits" title="Shuffle">
            <Icon name="shuffle" size={16} />
          </button>
        )}
      </div>}
      {need ? null : !outfits ? (
        <div className="look-row waiting" />
      ) : outfits.length === 0 ? (
        <p className="empty">
          Nothing good with this yet. A few more pieces will change that.
        </p>
      ) : (
        <div className="look-row" data-noswipe>
          {outfits.map((o) => (
            <OutfitCard
              key={o.key}
              items={o.items}
              owned={owned}
              onLook={() => p.onTryOn(o.items)}
              saved={p.savedKeys.has(o.key)}
              onSave={() => p.onSaveOutfit(o.items, o.score, o.reasons)}
            />
          ))}
        </div>
      )}
      {(item.imageCredit || (!isOwned && commissionOn())) && (
        <p className="detail-foot">
          {item.imageCredit && (
            <>
              Photo:{' '}
              <a href={item.imageCredit.url} target="_blank" rel="noreferrer noopener">
                {item.imageCredit.name}
              </a>
              .{' '}
            </>
          )}
          {!isOwned && commissionOn() && 'Hanger may earn a commission when you buy through these links. Prices are the same for you.'}
        </p>
      )}
    </div>
  );
}
