import { describe, expect, it } from 'vitest';
import { localAnswer, type AssistantContext, type AssistantTurn } from './assistant';
import { CATALOG, STARTER_WARDROBE } from './data';
import type { Item, Shape } from '../types';

const all = new Map<string, Item>([...CATALOG, ...STARTER_WARDROBE].map((i) => [i.id, i]));
const ctx: AssistantContext = { wardrobe: STARTER_WARDROBE, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id) => all.get(id), canSearch: false, shopNudges: true };
/** Asks each question in turn, returns the last answer with its outfits as pieces. */
function ask(...questions: string[]) {
  const turns: AssistantTurn[] = [];
  for (const q of questions) turns.push({ role: 'user', content: q }, localAnswer(q, ctx, undefined, [...turns]));
  const a = turns[turns.length - 1];
  return { ...a, looks: (a.outfits ?? []).map((o) => o.itemIds.map((id) => all.get(id)!)) };
}
const shapes = (look: Item[]) => look.map((i) => i.shape);
const none = (looks: Item[][], ...bad: Shape[]) => looks.length > 0 && looks.every((l) => !shapes(l).some((x) => bad.includes(x)));

describe('the stylist without AI', () => {
  it('dresses for the weather in the question', () => {
    for (const q of ['its 95 degrees out what do i wear', 'rooftop party in summer', 'wedding guest outfit in june', 'beach']) expect(none(ask(q).looks, 'coat', 'knit', 'hoodie', 'jacket'), q).toBe(true);
    for (const l of ask('snowing today help').looks) expect(shapes(l)).toContain('boots');
    for (const l of ask('what should i wear if it rains tomorrow').looks) expect(l.some((i) => i.category === 'outerwear')).toBe(true);
  });
  it('remembers the weather in a follow-up', () => {
    expect(none(ask('95 degrees today, what do i wear', 'something else').looks, 'coat', 'knit', 'jacket')).toBe(true);
  });
  it('leaves out what can’t be worn, and uses every piece you name', () => {
    expect(none(ask('my camel coat is at the cleaners, what should i wear').looks, 'coat')).toBe(true);
    expect(none(ask('my jeans are in the wash what do i wear to school').looks, 'jeans')).toBe(true);
    for (const l of ask('make me an outfit with my black tee and olive shorts').looks) expect(l.map((i) => i.id)).toEqual(expect.arrayContaining(['own-black-tee', 'own-olive-shorts']));
    for (const l of ask('build an outfit around my tan tote').looks) expect(l.map((i) => i.id)).toContain('own-tote');
  });
  it('goes for the color you ask for', () => {
    const [l] = ask('all black outfit').looks;
    expect(l.filter((i) => /black/i.test(i.name)).length).toBeGreaterThanOrEqual(3);
  });
  it('knows what is in the closet', () => {
    expect(ask('do i have any boots?').content).toContain('brown leather boots');
    expect(ask('what do i own thats black').content).toMatch(/^Three/);
    expect(ask('do i own a dress').content).toMatch(/^Nothing like that/);
  });
  it('answers the question asked before showing outfits', () => {
    expect(ask('jeans or chinos for dinner?').content).toMatch(/^The beige chinos/);
    expect(ask('is my hoodie good for a restaurant').content).toMatch(/too relaxed/);
    expect(ask('is 40 degrees too cold for shorts').content).toMatch(/^Yes/);
    expect(ask('does brown go with black?').content).toMatch(/^Yes/);
    expect(ask('what should i wear to dinner', 'why this one?').content).not.toMatch(/AI connection/);
  });
  it('keeps care advice for care questions', () => {
    expect(ask('how do i wash wool?').content).toMatch(/cool water/);
    expect(ask('i spilled coffee on my chinos').content).toMatch(/cold water/);
    expect(ask('can i wear white sneakers with a suit?').content).not.toMatch(/toothbrush/);
    expect(ask('is it ok to wear black to a wedding').content).toMatch(/black is fine/);
  });
  it('shops for the kind you name, and not at a coffee shop', () => {
    const a = ask('shoes under 100 dollars');
    expect(a.picks!.every((p) => all.get(p.itemId)!.category === 'shoes' && all.get(p.itemId)!.price! <= 100)).toBe(true);
    expect(ask('first date at a coffee shop').picks).toBeUndefined();
  });
});
