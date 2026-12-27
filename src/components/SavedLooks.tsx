import { total } from '../lib/money';
import { useState } from 'react';
import type { Item, SavedOutfit } from '../types';
import { shareOutfit } from '../lib/share';
import { OutfitCard } from './OutfitCard';
import { OrbStage } from './OrbStage';
import { More } from './More';

interface Props {
  outfits: SavedOutfit[];
  owned: Set<string>;
  resolve: (id: string) => Item | undefined;
  onTryOn: (items: Item[]) => void;
  onWear: (outfit: SavedOutfit) => void;
  onRemove: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onGoMix: () => void;
}

/** Outfits you saved: name them, wear them, try them on. */
export function SavedLooks({ outfits: all, owned, resolve, onTryOn, onWear, onRemove, onRename, onGoMix }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  // A look whose clothes have all left the closet has nothing to show.
  const outfits = all.filter((o) => o.itemIds.some(resolve));

  if (!outfits.length)
    return (
      <div className="empty-state small">
        <OrbStage />
        <h2>No saved looks yet</h2>
        <p>Tap the heart on any outfit and it hangs here.</p>
        <button className="btn primary" onClick={onGoMix}>
          Make an outfit
        </button>
      </div>
    );

  const small = outfits.length > 4;
  return (
    <div className={`outfit-grid compact saved${small ? ' two' : ''}`}>
      {outfits.map((o) => {
        const its = o.itemIds.map(resolve).filter((i): i is Item => !!i);
        // Two in a row: price tags would cover the pieces, so what's left to buy is said once, underneath.
        const missing = small ? its.filter((i) => !owned.has(i.id)) : [];
        const buy = missing.length ? `${total(missing) || missing.length} to buy` : '';
        return (
          <div key={o.id} className={`saved-look${editing === o.id ? ' naming' : ''}`}>
            <OutfitCard
              items={its}
              owned={small ? undefined : owned}
              onLook={() => onTryOn(its)}
              title={
                editing === o.id ? (
                  <form
                    className="name-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      onRename(o.id, draft);
                      setEditing(null);
                    }}
                  >
                    <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Monday meetings" aria-label="Name this look" maxLength={40} />
                    <button className="btn primary small">Save</button>
                  </form>
                ) : (
                  <button className="look-name" onClick={() => (setEditing(o.id), setDraft(o.name ?? ''))} aria-label={`${o.name ? `Rename ${o.name}` : 'Name this look'}${buy && `, ${buy}`}`}>
                    {o.name ?? (small ? 'Name it' : 'Name this look')}
                    {buy && <small>{buy}</small>}
                  </button>
                )
              }
            >
              {editing !== o.id && (
                <More
                  label="More for this look"
                  items={[
                    { label: o.worn ? `Wore it today (${o.worn}×)` : 'Wore it today', icon: 'check', run: () => onWear(o) },
                    { label: 'Style it', icon: 'person', run: () => onTryOn(its) },
                    { label: 'Save as image', icon: 'share', run: () => shareOutfit(its, o.name) },
                    { label: 'Remove', icon: 'trash', run: () => onRemove(o.id) },
                  ]}
                />
              )}
            </OutfitCard>
          </div>
        );
      })}
    </div>
  );
}
