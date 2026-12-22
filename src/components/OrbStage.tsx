import { Orb, type OrbMood } from './Orb';

/** The opening scene's composition, for quiet moments: the orb in the middle, light rippling out. */
export function OrbStage({ size = 112, mood = 'hello' }: { size?: number; mood?: OrbMood }) {
  return (
    <div className={`orb-stage ${mood === 'thinking' ? 'busy' : ''}`} style={{ '--orb': `${size}px` } as React.CSSProperties} aria-hidden="true">
      <i />
      <i />
      <Orb size={size} mood={mood} alive />
    </div>
  );
}
