import { money, price } from '../lib/money';
import { useMemo, useState } from 'react';
import type { Item } from '../types';
import { SHAPES } from '../types';
import { colorName } from '../lib/colors';
import { currentSeason, generateOutfits, matchStats, plural, sameKind, similarOwned } from '../lib/outfits';
import { perOutfit } from '../views/Shop';
import { ItemArt } from './GarmentArt';
import { OutfitCard } from './OutfitCard';
import { Icon } from './Icon';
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
}

export function ItemDetail(p: Props) {
  const { item, wardrobe, owned, wished } = p;
  const isOwned = owned.has(item.id);
  const isWished = wished.has(item.id);
  const [seed, setSeed] = useState(1);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [more, setMore] = useState(false);

  const outfits = useMemo(
    () => {
      const pool = wardrobe.filter((w) => w.id !== item.id);
      const now = generateOutfits(pool, { lock: [item], limit: 6, seed, season: currentSeason() });
      return now.length ? now : generateOutfits(pool, { lock: [item], limit: 6, seed });
    },
    [item, wardrobe, seed],
  );
  const stats = useMemo(() => matchStats(item, wardrobe), [item, wardrobe]);
  const similar = useMemo(() => (isOwned ? [] : similarOwned(item, wardrobe)), [item, wardrobe, isOwned]);
  const kin = useMemo(() => (isOwned || similar.length ? [] : sameKind(item, wardrobe)), [item, wardrobe, isOwned, similar.length]);
  // Pieces it could be worn with at all: everything that isn't the same kind of piece.
  const pairable = wardrobe.filter((w) => w.id !== item.id && w.category !== 'accessory' && w.category !== item.category && !(item.category === 'dress' && (w.category === 'top' || w.category === 'bottom'))).length;
  const ratio = pairable ? stats.partners / pairable : 0;
  const verdict: { tone: 'good' | 'ok' | 'weak'; text: string } = !stats.partners
    ? { tone: 'weak', text: 'Skip for now: nothing you own goes with it yet.' }
    : similar.length
      ? { tone: 'weak', text: `Think twice: you already own something very similar.` }
      : ratio >= 0.6 && stats.outfits >= 3
        ? kin.length
          ? { tone: 'ok', text: `Goes with almost everything, but you already have ${plural(kin.length, SHAPES[item.shape].label.toLowerCase())}.` }
          : { tone: 'good', text: `Strong buy: it goes with ${stats.partners} of the ${pairable} pieces it could be worn with.` }
        : ratio >= 0.3
          ? { tone: 'ok', text: `Good fit: it goes with ${stats.partners} of the ${pairable} pieces it could be worn with.` }
          : { tone: 'weak', text: `Limited: it goes with only ${stats.partners} of the ${pairable} pieces it could be worn with.` };
  const value = !isOwned ? perOutfit(item, stats.outfits) : undefined;

  return (
    <div className="detail">
      <div className="detail-head">
        <ItemArt item={item} className="big" />
        <div>
          <h2>{item.name}</h2>
          <p className="meta">
            {item.price != null && <b>{item.id.startsWith('shop-') ? `~${price(item)}` : price(item)}</b>}
            {item.price != null && item.id.startsWith('shop-') && <span>typical price ·</span>}
            <span>{item.store ?? item.brand ?? SHAPES[item.shape].label}</span>
            <span className="dot" style={{ background: item.color }} />
            {colorName(item.color)}
          </p>
          {item.imageCredit && (
            <p className="credit">
              Photo:{' '}
              <a href={item.imageCredit.url} target="_blank" rel="noreferrer noopener">
                {item.imageCredit.name}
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
              <span>{stats.partners === 1 ? 'piece goes with it' : 'pieces go with it'}</span>
            </div>
            <div>
              <b>{stats.outfits}</b>
              <span>{stats.outfits === 1 ? 'good outfit' : 'good outfits'}</span>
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
          {!isOwned && (
            <p className={`verdict ${verdict.tone}`}>
              {verdict.tone === 'good' && <Icon name="check" size={16} />}
              {verdict.text}
              {value && <span className="verdict-value"> About {value} per new outfit.</span>}
            </p>
          )}
          {!isOwned && similar.length > 0 && (
            <p className="similar">
              You already own {similar.length === 1 ? 'something very similar' : `${similar.length} similar pieces`}: {similar.map((s) => s.name).join(', ')}.
            </p>
          )}
          {!isOwned && kin.length > 0 && (
            <p className="similar soft">
              You already have {plural(kin.length, SHAPES[item.shape].label.toLowerCase())}: {kin.slice(0, 3).map((s) => s.name).join(', ')}.
            </p>
          )}
          <div className="actions">
            {isOwned ? (
              <>
                <button className="btn primary" onClick={() => p.onTryOn(outfits[0]?.items ?? [item])}>
                  Style it
                </button>
                <button className="btn ghost" onClick={() => p.onWore(item)}>
                  Wore it today
                </button>
                <button className="btn ghost" onClick={() => p.onAway(item, !item.away)}>
                  {item.away ? 'It’s clean again' : 'In the laundry'}
                </button>
                <button className="btn ghost icon-only more-btn" aria-expanded={more} aria-label="More options" onClick={() => setMore(!more)}>
                  <Icon name="more" size={18} />
                </button>
                {more && (
                  <div className="more-row">
                    <button className="link" onClick={() => p.onBuildAround(item)}>
                      Build outfits around it
                    </button>
                    <button className="link" onClick={() => p.onEdit(item)}>
                      Edit details
                    </button>
                    {confirmRemove ? (
                      <button className="link danger-link" onClick={() => p.onRemove(item)} onBlur={() => setConfirmRemove(false)}>
                        Tap again to remove
                      </button>
                    ) : (
                      <button className="link danger-link" onClick={() => setConfirmRemove(true)}>
                        Remove from closet
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <a className="btn primary" href={shopLink(item).href} target="_blank" rel="noreferrer noopener sponsored" onClick={() => shopClicked(item)}>
                  {item.url || item.buy ? `Shop at ${item.store ?? 'the store'}` : 'Find it in stores'} <Icon name="external" size={15} />
                </a>
                <button className="btn ghost" onClick={() => p.onTryOn(outfits[0]?.items ?? [item])}>
                  Style it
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
                {commissionOn() && <p className="disclosure">Hanger may earn a commission when you buy through these links. Prices are the same for you.</p>}
                <div className="more-row">
                  <button className="link" onClick={() => p.onBuy(item)}>
                    I bought it
                  </button>
                  {item.id.startsWith('find-') && (
                    <button className="link" onClick={() => p.onEdit(item)}>
                      Edit details
                    </button>
                  )}
                </div>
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
                    Style it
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
