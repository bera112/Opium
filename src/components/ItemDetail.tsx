import { money, price } from '../lib/money';
import { useMemo, useState } from 'react';
import type { Item } from '../types';
import { SHAPES } from '../types';
import { colorName } from '../lib/colors';
import { generateOutfits, matchStats, similarOwned } from '../lib/outfits';
import { ItemArt } from './GarmentArt';
import { OutfitCard } from './OutfitCard';
import { Icon } from './Icon';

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
}

export function ItemDetail(p: Props) {
  const { item, wardrobe, owned, wished } = p;
  const isOwned = owned.has(item.id);
  const isWished = wished.has(item.id);
  const [seed, setSeed] = useState(1);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const outfits = useMemo(
    () => generateOutfits(wardrobe.filter((w) => w.id !== item.id), { lock: [item], limit: 6, seed }),
    [item, wardrobe, seed],
  );
  const stats = useMemo(() => matchStats(item, wardrobe), [item, wardrobe]);
  const similar = useMemo(() => (isOwned ? [] : similarOwned(item, wardrobe)), [item, wardrobe, isOwned]);

  return (
    <div className="detail">
      <div className="detail-head">
        <ItemArt item={item} className="big" />
        <div>
          <h2>{item.name}</h2>
          <p className="meta">
            {item.price != null && <b>{item.id.startsWith('shop-') ? `~${price(item)}` : price(item)}</b>}
            {item.id.startsWith('shop-') && 'typical price ·'}
            {item.store ?? item.brand ?? SHAPES[item.shape].label}
            <span className="dot" style={{ background: item.color }} />
            {colorName(item.color)}
          </p>
          {item.imageCredit && (
            <p className="credit">
              Photo:{' '}
              <a href={item.imageCredit.url} target="_blank" rel="noreferrer noopener">
                {item.imageCredit.name}
              </a>{' '}
              on{' '}
              <a href="https://unsplash.com/?utm_source=hanger&utm_medium=referral" target="_blank" rel="noreferrer noopener">
                Unsplash
              </a>
            </p>
          )}
          <div className="chips static">
            {item.styles.map((s) => (
              <span key={s} className="chip on">
                {s}
              </span>
            ))}
            {item.seasons.length < 4 &&
              item.seasons.map((s) => (
                <span key={s} className="chip">
                  {s}
                </span>
              ))}
          </div>
          <div className="stat-line">
            <div>
              <b>{stats.partners}</b>
              <span>{isOwned ? 'pieces it pairs with' : 'of your pieces it pairs with'}</span>
            </div>
            <div>
              <b>{stats.outfits}</b>
              <span>great outfits</span>
            </div>
            {isOwned && (
              <div>
                <b>{item.worn ?? 0}</b>
                <span>{item.worn === 1 ? 'time worn' : 'times worn'}</span>
              </div>
            )}
            {isOwned && item.price != null && (item.worn ?? 0) > 0 && (
              <div>
                <b>{money(item.price / item.worn!, item.currency)}</b>
                <span>per wear</span>
              </div>
            )}
          </div>
          {isOwned && item.lastWorn && <p className="muted tiny">Last worn {new Date(item.lastWorn).toLocaleDateString()}</p>}
          {!isOwned && similar.length > 0 && (
            <p className="similar">
              You already own {similar.length === 1 ? 'something very similar' : `${similar.length} similar pieces`}: {similar.map((s) => s.name).join(', ')}.
            </p>
          )}
          {!isOwned && (
            <p className={`verdict ${stats.partners >= 6 ? 'good' : stats.partners >= 3 ? 'ok' : 'weak'}`}>
              {stats.partners >= 6 && <Icon name="check" size={16} />}
              {stats.partners >= 6
                ? 'Strong buy. It slots right into your wardrobe.'
                : stats.partners >= 3
                  ? 'Decent fit. Works with a handful of your pieces.'
                  : stats.partners > 0
                    ? 'Limited fit. You would need more pieces to style it.'
                    : 'Hard to style with what you own right now.'}
            </p>
          )}
          <div className="actions">
            {isOwned ? (
              <>
                <button className="btn primary" onClick={() => p.onBuildAround(item)}>
                  Build outfits around it
                </button>
                <button className="btn ghost" onClick={() => p.onTryOn(outfits[0]?.items ?? [item])}>
                  Try it on
                </button>
                <button className="btn ghost" onClick={() => p.onWore(item)}>
                  Wore it today
                </button>
                <button className="btn ghost" onClick={() => p.onAway(item, !item.away)}>
                  {item.away ? 'Back in the closet' : 'In the wash'}
                </button>
                <button className="btn ghost" onClick={() => p.onEdit(item)}>
                  Edit
                </button>
                {confirmRemove ? (
                  <button className="btn primary danger-solid" onClick={() => p.onRemove(item)} onBlur={() => setConfirmRemove(false)}>
                    Tap again to remove
                  </button>
                ) : (
                  <button className="btn ghost danger" onClick={() => setConfirmRemove(true)}>
                    Remove
                  </button>
                )}
              </>
            ) : (
              <>
                <button className="btn primary" onClick={() => p.onTryOn(outfits[0]?.items ?? [item])}>
                  Try it on
                </button>
                <button className="btn ghost" onClick={() => p.onBuy(item)}>
                  I bought it
                </button>
                {isWished ? (
                  <button className="btn ghost" onClick={() => p.onUnwish(item.id)}>
                    <Icon name="heart" filled size={16} /> On wishlist
                  </button>
                ) : (
                  <button className="btn ghost" onClick={() => p.onWish(item)}>
                    <Icon name="heart" size={16} /> Wishlist
                  </button>
                )}
                {!item.url && (
                  <a className="btn ghost" href={`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(item.name)}`} target="_blank" rel="noreferrer noopener">
                    Search stores <Icon name="external" size={15} />
                  </a>
                )}
                {item.url && (
                  <a className="btn ghost" href={item.url} target="_blank" rel="noreferrer noopener">
                    Open store <Icon name="external" size={15} />
                  </a>
                )}
                {item.id.startsWith('find-') && (
                  <button className="btn ghost" onClick={() => p.onEdit(item)}>
                    Edit
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="section-head">
        <h3>{isOwned ? 'Outfits with this piece' : 'How you would wear it'}</h3>
        {outfits.length > 0 && (
          <button className="btn ghost small" onClick={() => setSeed((s) => s + 1)}>
            <Icon name="shuffle" size={15} /> Shuffle
          </button>
        )}
      </div>
      {outfits.length === 0 ? (
        <p className="empty">
          Not enough pieces yet to complete an outfit with this. Add {item.category === 'bottom' ? 'some tops' : item.category === 'top' ? 'some bottoms' : 'tops and bottoms'} to your wardrobe.
        </p>
      ) : (
        <div className="outfit-grid compact">
          {outfits.map((o) => (
            <OutfitCard
              key={o.key}
              items={o.items}
              score={o.score}
              reasons={o.reasons}
              owned={owned}
              highlightId={item.id}
              footer={
                <div className="actions">
                  <button className="btn primary small" onClick={() => p.onTryOn(o.items)}>
                    Try on
                  </button>
                  <button className="btn ghost small" disabled={p.savedKeys.has(o.key)} onClick={() => p.onSaveOutfit(o.items, o.score, o.reasons)}>
                    {p.savedKeys.has(o.key) ? 'Saved' : 'Save'}
                  </button>
                </div>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
