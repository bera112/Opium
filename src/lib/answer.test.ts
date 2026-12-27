import { describe, expect, it } from 'vitest';
import { clean, parseAnswer, recall, replySoFar, type AssistantContext } from './assistant';
import { CATALOG, STARTER_WARDROBE as W } from './data';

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
  it('never shows cards as text when the marker is missing', () => {
    const r = parseAnswer('Navy knit.\n```json\n{"outfits":[{"title":"Easy","itemIds":["a","b"]}]}\n```');
    expect(r.reply).toBe('Navy knit.');
    expect(r.outfits).toHaveLength(1);
    expect(replySoFar('Navy knit.\n{"outf')).toBe('Navy knit.');
    expect(replySoFar('Wear the **navy knit** \u{1F600}')).toBe('Wear the navy knit');
  });
  it('remembers the outfits it showed', () => {
    const said = recall({ role: 'assistant', content: 'This one.', outfits: [{ title: 'Easy', itemIds: ['a', 'b'] }] }, true);
    expect(parseAnswer(said)).toMatchObject({ reply: 'This one.', outfits: [{ itemIds: ['a', 'b'] }] });
  });
});

describe('what the AI sends is checked', () => {
  const ctx: AssistantContext = { wardrobe: W, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id) => W.find((i) => i.id === id), canSearch: false };
  const one = (c: string) => W.filter((i) => i.category === c).map((i) => i.id);
  const [tops, bottoms, shoes] = [one('top'), one('bottom'), one('shoes')];
  const wear = (itemIds: unknown, wardrobe = W) => clean({ reply: 'x', outfits: [{ title: '', itemIds }] }, { ...ctx, wardrobe }).outfits!.map((o) => o.itemIds);
  it('keeps real outfits and drops made-up ones', () => {
    expect(wear([tops[0], bottoms[0], shoes[0]])).toEqual([[tops[0], bottoms[0], shoes[0]]]);
    expect(wear([tops[0], 'nope', shoes[0]])).toEqual([]);
    expect(wear('nope')).toEqual([]);
  });
  it('wears one of each and nothing in the wash', () => {
    expect(wear([tops[0], tops[1], bottoms[0], shoes[0]])).toEqual([[tops[0], bottoms[0], shoes[0]]]);
    expect(wear([tops[0], bottoms[0], shoes[0]], W.map((i) => (i.id === shoes[0] ? { ...i, away: true } : i)))).toEqual([[tops[0], bottoms[0]]]);
  });
  it('survives nonsense', () => {
    for (const raw of [{}, { reply: 3, outfits: 'x', picks: [null], actions: [null] }, { outfits: [null, {}], actions: [{ type: 'plan' }] }]) expect(clean(raw as never, ctx).content).toBeTruthy();
  });
});
