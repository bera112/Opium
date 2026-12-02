import { Icon, type IconName } from './Icon';

interface Props {
  onPhotos: (files: File[]) => void;
  onManual: () => void;
  onFind: () => void;
}

/** What the "+" in the tab bar opens: the ways to add clothes. */
export function AddSheet({ onPhotos, onManual, onFind }: Props) {
  const Row = ({ icon, title, text, onClick }: { icon: IconName; title: string; text: string; onClick?: () => void }) => (
    <button className="add-row" onClick={onClick}>
      <span className="add-icon">
        <Icon name={icon} size={22} />
      </span>
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
    </button>
  );
  return (
    <div className="add-sheet">
      <h2>Add to your closet</h2>
      <label className="add-row primary">
        <span className="add-icon">
          <Icon name="camera" size={22} />
        </span>
        <span>
          <b>Take or choose photos</b>
          <small>Add several at once. Backgrounds are removed and details filled in for you.</small>
        </span>
        <input type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files?.length && onPhotos(Array.from(e.target.files))} />
      </label>
      <Row icon="edit" title="Add without a photo" text="Pick a type and color; Hanger draws it for you." onClick={onManual} />
      <Row icon="heart" title="Save something from a store" text="See how it works with your clothes before you buy." onClick={onFind} />
    </div>
  );
}
