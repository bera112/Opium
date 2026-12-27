import { FilePick } from './FilePick';
import { Icon } from './Icon';
import { OrbStage } from './OrbStage';

interface Props {
  title: string;
  text: string;
  onPhotos: (files: File[]) => void;
  onManual: () => void;
  onSample?: () => void;
}

/** What a tab shows until there are clothes to show: photos first, two quieter ways after. */
export function FirstPieces({ title, text, onPhotos, onManual, onSample }: Props) {
  return (
    <div className="empty-state first-pieces">
      <OrbStage />
      <h2>{title}</h2>
      <p>{text}</p>
      <FilePick className="btn primary" accept="image/*" multiple onFiles={onPhotos}>
        <Icon name="camera" size={18} /> Add photos
      </FilePick>
      <div className="quiet-ways">
        <button className="text-btn" onClick={onManual}>
          Add without a photo
        </button>
        {onSample && (
          <button className="text-btn" onClick={onSample}>
            Use sample clothes
          </button>
        )}
      </div>
    </div>
  );
}
