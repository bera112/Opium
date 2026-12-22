import { describe, expect, it } from 'vitest';
import { CATALOG, STARTER_WARDROBE } from './data';
import { budgetIn, localAnswer, tripDays, type AssistantContext } from './assistant';
import { colorName } from './colors';
import { planTrip } from './pack';

const all = [...CATALOG, ...STARTER_WARDROBE];
const ctx = (over: Partial<AssistantContext> = {}): AssistantContext => ({
  wardrobe: STARTER_WARDROBE,
  shop: CATALOG,
  wishlist: [],
  saved: [],
  signals: [],
  plans: {},
  wearLog: [],
  lookup: (id) => all.find((i) => i.id === id),
  canSearch: false,
  ...over,
});
const owned = new Set(STARTER_WARDROBE.map((i) => i.id));

// Questions are the testers' own words.
describe('on-device stylist', () => {
  it('plans a week of different outfits, each with its own day', () => {
    const a = localAnswer('Plan my week', ctx());
    const looks = a.outfits!.map((o) => [...o.itemIds].sort().join('|'));
    expect(looks.length).toBe(5);
    expect(new Set(looks).size).toBe(5);
    const tops = a.outfits!.map((o) => o.itemIds.find((id) => ['tee', 'shirt', 'knit', 'hoodie'].includes(all.find((i) => i.id === id)!.shape)));
    expect(new Set(tops).size).toBeGreaterThanOrEqual(4);
    expect(new Set(a.actions!.map((x) => x.type === 'plan' && x.day)).size).toBe(5);
  });

  it('does not lead with jeans for a wedding', () => {
    expect(localAnswer('what should I wear to a wedding', ctx()).outfits![0].itemIds).not.toContain('own-jeans');
  });

  it('puts the named piece in every outfit', () => {
    const a = localAnswer('New ways to wear my white cotton tee', ctx());
    expect(a.outfits!.length).toBeGreaterThan(1);
    expect(a.outfits!.every((o) => o.itemIds.includes('own-white-tee'))).toBe(true);
  });

  it('says hello back, and does not push outfits on unrelated questions', () => {
    for (const q of ['hi', 'Hey!', 'thanks', 'who won the football']) expect(localAnswer(q, ctx()).outfits).toBeUndefined();
    expect(localAnswer('hey what should I wear', ctx()).outfits?.length).toBeGreaterThan(0);
  });

  it('names a dark burgundy burgundy, not black', () => {
    expect(colorName('#4a0d14')).toBe('Burgundy');
    expect(colorName('#1b1b1b')).toBe('Black');
    expect(colorName('#14161c')).toBe('Black');
  });

  it('answers a wedding question with outfits from the closet', () => {
    for (const q of ['what should I wear to my niece’s wedding', 'What should I wear to a wedding?']) {
      const a = localAnswer(q, ctx());
      expect(a.outfits?.length).toBeGreaterThan(0);
      expect(a.outfits!.every((o) => o.itemIds.every((id) => owned.has(id)))).toBe(true);
      expect(a.content).not.toMatch(/Add a top/);
    }
  });

  it('answers "buy less" with what you own, never a shopping list', () => {
    const a = localAnswer('I want to buy less. What in my closet am I not wearing?', ctx());
    expect(a.picks ?? []).toHaveLength(0);
    expect(a.outfits?.length).toBeGreaterThan(0);
  });

  it('never suggests buying when shopping suggestions are off', () => {
    const a = localAnswer('What should I buy next?', ctx({ shopNudges: false }));
    expect(a.picks ?? []).toHaveLength(0);
    expect(a.content).toMatch(/shopping suggestions off/);
  });

  it('finds cheaper alternatives of the same kind', () => {
    const a = localAnswer('Find cheaper alternatives to the off-white chunky sneakers (about $135)', ctx());
    expect(a.picks?.length).toBeGreaterThan(0);
    for (const p of a.picks!) {
      const i = CATALOG.find((c) => c.id === p.itemId)!;
      expect(i.price!).toBeLessThan(135);
      expect(i.category).toBe('shoes');
    }
  });

  it('keeps to a budget and leads with the best value', () => {
    const a = localAnswer('what one cheap piece would add the most outfits? budget $30', ctx());
    expect(a.picks?.length).toBeGreaterThan(0);
    for (const p of a.picks!) expect(CATALOG.find((c) => c.id === p.itemId)!.price!).toBeLessThanOrEqual(30);
    expect(a.content).toMatch(/Best value under \$30/);
  });

  it('carries trip length into the packing planner', () => {
    const a = localAnswer('pack for three days in Lisbon', ctx());
    const go = a.actions?.find((x) => x.type === 'go');
    expect(go && go.type === 'go' && go.pack?.days).toBe(3);
    expect(a.content).toMatch(/Lisbon/);
    expect(tripDays('a long weekend')).toBe(3);
    expect(tripDays('4 nights')).toBe(5);
    expect(budgetIn('under $40 please')).toBe(40);
  });

  it('leads with what works, not with a warning', () => {
    const a = localAnswer('what should I wear for a dinner date', ctx());
    expect(a.content).not.toMatch(/^Mixes|^Little contrast|^Colors compete/);
    expect(a.content.length).toBeGreaterThan(30);
  });
});

describe('small fixes', () => {
  it('calls a cool grey a grey, not lavender', () => {
    expect(colorName('#b8bcc2')).toBe('Grey');
  });

  it('packs more than one top for a four-day trip', () => {
    const plan = planTrip(STARTER_WARDROBE, { days: 4, occasions: ['smart'], season: 'any', light: true })!;
    const tops = new Set(plan.days.map((d) => d.items.find((i) => i.category === 'top' || i.category === 'dress')?.id));
    expect(tops.size).toBeGreaterThan(1);
  });
});
