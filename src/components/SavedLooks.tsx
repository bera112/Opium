import { useState } from 'react';
import type { Item, SavedOutfit } from '../types';
import { shareOutfit } from '../lib/share';
import { OutfitCard } from './OutfitCard';

interface Props {
  outfits: SavedOutfit[];
  owned: Set<string>;
  resolve: (id: string) => Item | undefined;
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  onWear: (outfit: SavedOutfit) => void;
  onRemove: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onGoMix: () => void;
}

/** Outfits you saved: name them, wear them, try them on. */
export function SavedLooks({ outfits, owned, resolve, onOpen, onTryOn, onWear, onRemove, onRename, onGoMix }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  if (!outfits.length)
    return (
      <div className="empty-state small">
        <h2>No saved looks yet</h2>
        <p>When you find an outfit you like in Mix &amp; match or Ideas, tap Save. It appears here, ready to name, wear or plan.</p>
        <button className="btn primary" onClick={onGoMix}>
          Go to Mix &amp; match
        </button>
      </div>
    );

  return (
    <div className="outfit-grid compact saved">
      {outfits.map((o) => {
        const its = o.itemIds.map(resolve).filter((i): i is Item => !!i);
        return (
          <div key={o.id} className="saved-look">
            {editing === o.id ? (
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
              <button className="look-name" onClick={() => (setEditing(o.id), setDraft(o.name ?? ''))} aria-label={o.name ? `Rename ${o.name}` : 'Name this look'}>
                <b>{o.name ?? 'Untitled look'}</b>
                <span className="link small">{o.name ? 'Rename' : 'Add a name'}</span>
              </button>
            )}
            <OutfitCard
              items={its}
              score={o.score}
              reasons={o.reasons}
              owned={owned}
              onItemClick={onOpen}
              onShare={() => shareOutfit(its, o.score)}
              footer={
                <div className="actions">
                  <button className="btn primary small" onClick={() => onTryOn(its)}>
                    Style it
                  </button>
                  <button className="btn ghost small" onClick={() => onWear(o)}>
                    {o.worn ? `Wore it today (${o.worn}×)` : 'Wore it today'}
                  </button>
                  <button className="btn ghost small danger" onClick={() => onRemove(o.id)}>
                    Remove
                  </button>
                </div>
              }
            />
          </div>
        );
      })}
    </div>
  );
}
