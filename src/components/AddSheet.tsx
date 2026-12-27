import { Icon, type IconName } from './Icon';
import { FilePick } from './FilePick';

interface Props {
  onPhotos: (files: File[]) => void;
  onManual: () => void;
  onFind: () => void;
  onLens: () => void;
}

/** What the "+" in the tab bar opens: the ways to add clothes. */
export function AddSheet({ onPhotos, onManual, onFind, onLens }: Props) {
  const Row = ({ icon, title, text, onClick }: { icon: IconName; title: string; text: string; onClick?: () => void }) => (
    <button className="add-row" onClick={onClick}>
      <span className="add-icon">
        <Icon name={icon} size={22} />
      </span>
      <span className="add-text">
        <b>{title}</b>
        <small>{text}</small>
      </span>
    </button>
  );
  return (
    <div className="add-sheet">
      <h2>Add to your closet</h2>
      <FilePick className="add-row primary" accept="image/*" multiple onFiles={onPhotos}>
        <span className="add-icon">
          <Icon name="camera" size={22} />
        </span>
        <span className="add-text">
          <b>Take or choose photos</b>
          <small>Add several at once. The background is removed for you.</small>
        </span>
      </FilePick>
      <Row icon="search" title="Find it online from a screenshot" text="Use a screenshot or photo, and Hanger adds the real product with the store’s photo." onClick={onLens} />
      <Row icon="edit" title="Type what you own" text="Like “white tee, blue jeans, black boots”. Hanger draws each one." onClick={onManual} />
      <Row icon="heart" title="Save something from a store" text="Before you buy it, see how it goes with your clothes." onClick={onFind} />
    </div>
  );
}
