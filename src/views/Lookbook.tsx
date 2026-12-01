import type { Item, SavedOutfit } from '../types';
import { OutfitCard } from '../components/OutfitCard';

interface Props {
  outfits: SavedOutfit[];
  resolve: (id: string) => Item | undefined;
  owned: Set<string>;
  onOpen: (item: Item) => void;
  onWear: (id: string) => void;
  onRemove: (id: string) => void;
  onBrowse: () => void;
  onTryOn: (items: Item[]) => void;
}

export function Lookbook({ outfits, resolve, owned, onOpen, onWear, onRemove, onBrowse, onTryOn }: Props) {
  if (!outfits.length) {
    return (
      <div className="empty-state">
        <h2>No saved outfits yet</h2>
        <p>Save the looks you like from the Outfits tab or from any item, and they will live here.</p>
        <button className="btn primary" onClick={onBrowse}>
          Generate outfits
        </button>
      </div>
    );
  }
  return (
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
            footer={
              <div className="actions">
                <button className="btn primary small" onClick={() => onTryOn(items)}>
                  Try on
                </button>
                <button className="btn ghost small" onClick={() => onWear(o.id)}>
                  Wore it {o.worn ? `· ${o.worn}×` : ''}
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
  );
}
