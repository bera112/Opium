import type { Shape } from '../types';
import { SHAPES } from '../types';

/** The likely types read from a photo, best first: one tap fixes a wrong guess. */
export function ShapeChips({ guesses, shape, onPick }: { guesses: Shape[]; shape: Shape; onPick: (s: Shape) => void }) {
  return (
    <div className="chips" role="group" aria-label="Looks like">
      {guesses.map((g) => (
        <button type="button" key={g} className={`chip ${g === shape ? 'on' : ''}`} aria-pressed={g === shape} onClick={() => onPick(g)}>
          {SHAPES[g].label}
        </button>
      ))}
    </div>
  );
}
