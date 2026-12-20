import { describe, expect, it } from 'vitest';
import { parseAnswer, replySoFar } from './assistant';

describe('streamed answers', () => {
  it('shows only the readable reply while streaming', () => {
    expect(replySoFar('Wear the navy knit')).toBe('Wear the navy knit');
    expect(replySoFar('Wear the navy knit.\n<<CA')).toBe('Wear the navy knit.');
    expect(replySoFar('{"reply"')).toBe('');
  });
  it('splits the reply from the cards', () => {
    const r = parseAnswer('Navy knit and jeans.\n<<CARDS>> {"outfits":[{"title":"Easy","itemIds":["a","b"]}],"picks":[],"actions":[]}');
    expect(r.reply).toBe('Navy knit and jeans.');
    expect(r.outfits).toEqual([{ title: 'Easy', itemIds: ['a', 'b'] }]);
  });
  it('accepts plain JSON or plain text', () => {
    expect(parseAnswer('{"reply":"Hi","outfits":[]}').reply).toBe('Hi');
    expect(parseAnswer('Just text').reply).toBe('Just text');
    expect(parseAnswer('Text\n<<CARDS>> not json').reply).toBe('Text');
  });
});
