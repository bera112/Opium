import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG, STARTER_WARDROBE } from './data';
import { localAnswer, wishIn, type AssistantContext, type AssistantTurn } from './assistant';
import { todaysOutfit, warmth } from './outfits';

const all = [...CATALOG, ...STARTER_WARDROBE];
const get = (id: string) => all.find((i) => i.id === id)!;
const ctx: AssistantContext = { wardrobe: STARTER_WARDROBE, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: get, canSearch: false };

/** Says each line in turn and returns every answer. */
function talk(...lines: string[]) {
  const history: AssistantTurn[] = [];
  return lines.map((q) => {
    const a = localAnswer(q, ctx, undefined, history);
    history.push({ role: 'user', content: q }, a);
    return { ...a, looks: (a.outfits ?? []).map((o) => o.itemIds.map(get)) };
  });
}
const has = (look: { shape: string }[], shape: string) => look.some((i) => i.shape === shape);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

for (const [season, day] of [['winter', '2026-12-23T10:00'], ['summer', '2026-07-10T10:00']]) {
  describe(`changing an outfit by talking (${season})`, () => {
    beforeEach(() => void vi.setSystemTime(new Date(day)));

    it('keeps the wedding in mind across changes', () => {
      const [first, second, third] = talk('What should I wear to a wedding?', 'something warmer without the coat', 'ok but not the loafers');
      for (const a of [first, second, third]) {
        expect(a.looks.length).toBeGreaterThan(0);
        for (const l of a.looks) for (const s of ['jeans', 'tee', 'hoodie', 'sneakers', 'shorts']) expect(has(l, s)).toBe(false);
      }
      expect([...second.looks, ...third.looks].some((l) => has(l, 'coat'))).toBe(false);
      expect(third.looks.some((l) => has(l, 'dressShoes'))).toBe(false);
    });

    it('changes only the piece you name', () => {
      for (const [ask, category] of [['different shoes', 'shoes'], ['another top please', 'top'], ['swap the pants', 'bottom']]) {
        const [a, b] = talk('What should I wear today?', ask);
        expect(b.looks.length, ask).toBeGreaterThan(0);
        const rest = (l: { id: string; category: string }[]) => l.filter((i) => i.category !== category).map((i) => i.id).sort();
        expect(rest(b.looks[0])).toEqual(rest(a.looks[0]));
        expect(b.looks[0].find((i) => i.category === category)!.id).not.toBe(a.looks[0].find((i) => i.category === category)!.id);
      }
    });

    it('never repeats a shown outfit for "something else"', () => {
      const answers = talk('What should I wear today?', 'something else', 'something else', 'another one');
      const keys = answers.flatMap((a) => a.looks.map((l) => l.map((i) => i.id).sort().join('|')));
      expect(new Set(keys).size).toBe(keys.length);
    });

    it('only says warmer when it is', () => {
      const [a, b] = talk('What should I wear today?', 'too cold');
      if (/^Warmer/.test(b.content)) expect(warmth(b.looks[0])).toBeGreaterThan(warmth(a.looks[0]));
      else expect(b.content).toMatch(/as warm as this gets/);
    });

    it('does not claim dressier when it is not, or offer it again', () => {
      const [, , c, d] = talk('What should I wear today?', 'Something warmer', 'Something dressier', 'Something dressier');
      expect(c.followUps).not.toContain('Something dressier');
      if (/^Dressier/.test(d.content)) expect(d.looks[0]).not.toEqual(c.looks[0]);
      expect(talk('What should I wear to a wedding?', 'Something warmer')[1].followUps).not.toContain('Something dressier');
    });

    if (season === 'summer')
      it('keeps wool out of July unless asked for warmth', () => {
        for (const a of talk('What should I wear to a wedding?', 'something else', 'something dressier')) for (const l of a.looks) expect(has(l, 'coat') || has(l, 'knit')).toBe(false);
      });

    it('changes a whole week too', () => {
      const [, b] = talk('Plan my week', 'no jeans');
      expect(b.looks).toHaveLength(5);
      expect(b.looks.some((l) => has(l, 'jeans'))).toBe(false);
    });

    it('starts over on a new question', () => {
      const [, , c] = talk('What should I wear to a wedding?', 'without the coat', 'What should I wear to the gym?');
      expect(c.content).not.toMatch(/No coat/);
      expect(c.looks[0].every((i) => i.styles.includes('sporty'))).toBe(true);
    });

    it('shows a different outfit every time you ask for another, and the same ones going back', () => {
      const going = Array.from({ length: 12 }, (_, n) => todaysOutfit(STARTER_WARDROBE, n, undefined, day)!);
      expect(new Set(going.map((o) => o.key)).size).toBe(12);
      for (let n = 1; n < 6; n++) expect(going[n].items.filter((i) => !['shoes', 'accessory'].includes(i.category)).some((i) => !going[n - 1].items.includes(i))).toBe(true);
      expect(todaysOutfit(STARTER_WARDROBE, 3, undefined, day)!.key).toBe(going[3].key);
    });

    it('rotates today’s outfit instead of leaning on one piece', () => {
      const count = new Map<string, number>();
      for (let n = 1; n <= 14; n++) for (const i of todaysOutfit(STARTER_WARDROBE, 0, undefined, `2026-${day.slice(5, 7)}-${String(n).padStart(2, '0')}`)!.items) count.set(i.id, (count.get(i.id) ?? 0) + 1);
      expect(Math.max(...count.values())).toBeLessThan(13);
      expect(count.get('own-beanie') ?? 0).toBeLessThan(8);
    });
  });
}

describe('understanding what to leave out', () => {
  beforeEach(() => void vi.setSystemTime(new Date('2026-12-23T10:00')));
  it('leaves out a piece named in a first question', () => {
    const [a] = talk('what should I wear without the camel wool coat');
    expect(a.looks.length).toBeGreaterThan(0);
    expect(a.looks.flat().some((i) => i.id === 'own-camel-coat')).toBe(false);
  });
  it('reads everyday phrasing', () => {
    const words = (q: string) => wishIn(q, STARTER_WARDROBE).without.map((w) => w.word);
    expect(words('I don’t want to wear jeans or boots')).toEqual(['jeans', 'boots']);
    expect(words('I hate the grey sweater')).toEqual(['grey sweater']);
    expect(words('not black')).toEqual(['black']);
    expect(words('I have no idea')).toEqual([]);
    expect(wishIn('too casual', STARTER_WARDROBE).dress).toBe(1);
    expect(wishIn('less formal', STARTER_WARDROBE).dress).toBe(-1);
  });
  it('does not rule out a piece you are unsure about', () => {
    const [a] = talk('I’m not sure which shoes to wear');
    expect(a.looks[0].some((i) => i.category === 'shoes')).toBe(true);
    const [b] = talk('No idea what top goes with my chinos');
    expect(b.looks.length).toBeGreaterThan(0);
    expect(b.looks.every((l) => l.some((i) => i.id === 'own-chinos') && l.some((i) => i.category === 'top'))).toBe(true);
  });
  it('hears "not too formal" as relaxed, not as formal', () => {
    const [a] = talk('What should I wear to work, not too formal');
    expect(a.content).not.toMatch(/full formal outfit/);
    expect(talk('What should I wear today?', 'less formal')[1].content).toMatch(/^More relaxed/);
  });
  it('does not answer shopping or small talk as a change', () => {
    const [, b, c] = talk('What should I wear today?', 'thanks', 'What should I buy next?');
    expect(b.outfits).toBeUndefined();
    expect(c.picks?.length).toBeGreaterThan(0);
  });
});
