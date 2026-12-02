import { useState } from 'react';
import type { Item, SavedOutfit } from '../types';
import { OutfitCard } from '../components/OutfitCard';
import { PageHead } from '../components/PageHead';
import { shareOutfit } from '../lib/share';
import { ItemArt } from '../components/GarmentArt';
import { dayKey, sortBySlot } from '../lib/outfits';

interface Props {
  outfits: SavedOutfit[];
  wearLog: { day: string; itemIds: string[] }[];
  resolve: (id: string) => Item | undefined;
  owned: Set<string>;
  onOpen: (item: Item) => void;
  onWear: (id: string) => void;
  onRemove: (id: string) => void;
  onBrowse: () => void;
  onTryOn: (items: Item[]) => void;
}

const FMT = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

function dayLabel(day: string): string {
  const today = dayKey();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (day === today) return 'Today';
  if (day === dayKey(y)) return 'Yesterday';
  const [yy, mm, dd] = day.split('-').map(Number);
  return FMT.format(new Date(yy, mm - 1, dd));
}

export function Lookbook({ outfits, wearLog, resolve, owned, onOpen, onWear, onRemove, onBrowse, onTryOn }: Props) {
  const [view, setView] = useState<'saved' | 'worn'>('saved');

  if (!outfits.length && !wearLog.length) {
    return (
      <div className="empty-state">
        <h2>No saved outfits yet</h2>
        <p>Save the looks you like from the Outfits tab or from any item, and they will live here. Outfits you log as worn show up here too.</p>
        <button className="btn primary" onClick={onBrowse}>
          Generate outfits
        </button>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title="Lookbook"
        sub={
          view === 'saved'
            ? `${outfits.length} saved ${outfits.length === 1 ? 'outfit' : 'outfits'}`
            : `${wearLog.length} ${wearLog.length === 1 ? 'day' : 'days'} logged`
        }
      />
      <div className="seg shop-seg">
        <button className={view === 'saved' ? 'on' : ''} onClick={() => setView('saved')}>
          Saved
        </button>
        <button className={view === 'worn' ? 'on' : ''} onClick={() => setView('worn')}>
          What I wore
        </button>
      </div>

      {view === 'worn' ? (
        wearLog.length === 0 ? (
          <div className="empty-state small">
            <h2>Nothing logged yet</h2>
            <p>Tap “Wearing it today” on the Wardrobe page, or “Wore it” on a saved outfit, and your days show up here.</p>
          </div>
        ) : (
          <ol className="wear-log">
            {wearLog.map((e) => {
              const items = sortBySlot(e.itemIds.map(resolve).filter((i): i is Item => !!i));
              return (
                <li key={e.day}>
                  <span className="log-day">{dayLabel(e.day)}</span>
                  <div className="log-pieces">
                    {items.map((i) => (
                      <button key={i.id} onClick={() => onOpen(i)} title={i.name}>
                        <ItemArt item={i} className="mini" />
                      </button>
                    ))}
                  </div>
                  <span className="log-names">{items.map((i) => i.name).join(' · ')}</span>
                  {items.length > 1 && (
                    <button className="btn ghost small" onClick={() => onTryOn(items)}>
                      Try on
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )
      ) : outfits.length === 0 ? (
        <div className="empty-state small">
          <h2>No saved outfits yet</h2>
          <p>Save the looks you like from the Outfits tab and they will live here.</p>
        </div>
      ) : (
        <div className="outfit-grid">
          {outfits.map((o) => {
            const items = o.itemIds.map(resolve).filter((i): i is Item => !!i);
            return (
              <OutfitCard
                key={o.id}
                items={items}
                score={o.score}
                reasons={o.reasons}
                owned={owned}
                onItemClick={onOpen}
                onShare={() => shareOutfit(items, o.score)}
                footer={
                  <div className="actions">
                    <button className="btn primary small" onClick={() => onTryOn(items)}>
                      Try on
                    </button>
                    <button className="btn ghost small" onClick={() => onWear(o.id)}>
                      {o.worn ? `Worn ${o.worn} ${o.worn === 1 ? 'time' : 'times'}` : 'Wore it'}
                    </button>
                    <button className="btn ghost small danger" onClick={() => onRemove(o.id)}>
                      Remove
                    </button>
                  </div>
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
