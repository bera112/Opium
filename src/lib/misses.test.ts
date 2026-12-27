import { knowHow } from './knowhow';
import { describe, expect, it } from 'vitest';
import type { Item } from '../types';
import { localAnswer, type AssistantContext } from './assistant';
import { setDisplayCurrency } from './money';
import { dayKey, todaysOutfit } from './outfits';
import { STARTER } from './store';

const W = STARTER.wardrobe;
const ctx = { wardrobe: W, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string): Item | undefined => W.find((i) => i.id === id), canSearch: false } as unknown as AssistantContext;
const shapes = (q: string) => (localAnswer(q, ctx).outfits ?? []).flatMap((o) => o.itemIds.map((id) => ctx.lookup(id)!.shape));

it('says so when the piece asked about is not in the closet', () => {
  const a = localAnswer('what goes with an orange tee', ctx);
  expect(a.content).toMatch(/^You don’t own an orange tee yet\. With one, I’d wear your /);
  expect(a.outfits![0].itemIds.every((id) => ctx.lookup(id))).toBe(true);
});

it('does not claim to know what you wear least before anything was logged', () => {
  expect(localAnswer('anything i should donate', ctx).content).toMatch(/^I can’t tell yet/);
});

it('answers small everyday questions', () => {
  for (const q of ['rate my style', 'what colors look good together', 'how do i look taller', 'what do i do with old clothes', 'cold but sunny']) expect(localAnswer(q, ctx).content, q).not.toMatch(/beyond me|can’t see you/);
});

it('never suggests heels or sandals for the rain when other shoes exist', () => {
  expect(shapes('it is raining what do i wear').some((s) => s === 'heels' || s === 'sandals')).toBe(false);
});

it('suggests something different every day of a week', () => {
  const main = (d: number) => todaysOutfit(W, 0, undefined, `2026-01-${String(d).padStart(2, '0')}`)!.items.filter((i) => i.category !== 'shoes' && i.category !== 'accessory').map((i) => i.id).join();
  for (let d = 6; d < 12; d++) expect(main(d)).not.toBe(main(d - 1));
});

it('brings a light coat in winter when there is no warm one', () => {
  const light = W.filter((i) => i.shape !== 'coat').map((i) => (i.category === 'outerwear' ? { ...i, seasons: ['spring' as const, 'fall' as const] } : i));
  const o = todaysOutfit(light, 0, { season: 'winter', needsLayer: true, wet: false }, '2026-01-07')!;
  expect(o.items.some((i) => i.category === 'outerwear')).toBe(true);
  expect(o.items.every((i) => light.includes(i))).toBe(true);
});

it('talks about money in the currency you picked', () => {
  const shop = [{ id: 'shop-cap', name: 'Navy cap', shape: 'cap', category: 'accessory', color: '#22304f', styles: ['casual'], seasons: [], price: 30, addedAt: 0 }] as unknown as Item[];
  const c = { ...ctx, shop, lookup: (id: string) => [...W, ...shop].find((i) => i.id === id) };
  setDisplayCurrency('TRY');
  try {
    // A $30 cap is about 1,230 lira: over a budget of 40 lira, under one of 2,000.
    expect(localAnswer('Show me something under 40', c).picks ?? []).toHaveLength(0);
    const a = localAnswer('Show me something under 2000 lira', c);
    expect(a.picks).toHaveLength(1);
    expect(a.content).not.toContain('$');
  } finally {
    setDisplayCurrency('USD');
  }
});

it('answers with the piece you asked about', () => {
  expect(localAnswer('pick shoes for me', ctx).content).toMatch(/^The .*(sneakers|boots|loafers)\. /);
  expect(localAnswer('what bag should i take', ctx).content).toMatch(/^You have one: the .*tote\. /);
  expect(localAnswer('capsule wardrobe from my clothes', ctx).content).toMatch(/^Start with these \d+: /);
});

it('never tells anyone to soak their shoes', () => {
  expect(localAnswer('my shoes smell', ctx).content).toMatch(/^Take out the insoles.*Never soak/);
  expect(localAnswer('my shirt smells', ctx).content).toContain('soak it');
});

it('does monochrome in a color you own', () => {
  const blues = W.filter((i) => i.color !== '#000000').map((i, n) => ({ ...i, id: `b${n}`, color: i.category === 'top' || i.category === 'bottom' ? '#8b1e2d' : i.color }));
  expect(localAnswer('monochrome look', { ...ctx, wardrobe: blues, lookup: (id) => blues.find((i) => i.id === id) }).content).toMatch(/red/);
});

describe('questions about the app and the calendar', () => {
  const ask = (q: string, extra: Partial<AssistantContext> = {}) => localAnswer(q, { ...ctx, ...extra });
  it('explains itself instead of dressing you', () => {
    for (const q of ['how do i add clothes', 'how does this work', 'is my data private', 'what stores do you use']) {
      const t = ask(q);
      expect(t.outfits ?? [], q).toHaveLength(0);
      expect(t.content, q).not.toMatch(/beyond me/);
    }
  });
  it('leaves out every coat for "no jacket"', () => {
    const t = ask('no jacket');
    expect(t.outfits!.length).toBeGreaterThan(0);
    for (const o of t.outfits!) for (const id of o.itemIds) expect(ctx.lookup(id)!.category).not.toBe('outerwear');
  });
  it('shows what is planned', () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const ids = ctx.wardrobe.slice(0, 3).map((i) => i.id);
    expect(ask('what am i wearing tomorrow', { plans: { [dayKey(d)]: ids } }).outfits![0].itemIds).toEqual(ids);
  });
  it('logs what you say you wore', () => {
    const a = ask('i wore my black tee and jeans today').actions![0];
    expect(a.type === 'wear' && a.itemIds).toHaveLength(2);
  });
});

it('takes any place you can name, and knows what an evening asks for', () => {
  for (const q of ['going to a quilting bee', 'im going to vegas', 'wine tasting', 'going to a rave', 'what do i wear to court', 'im bored of my clothes']) expect(localAnswer(q, ctx).outfits?.length, q).toBeGreaterThan(0);
  expect(localAnswer('what do i wear under a white shirt', ctx).content).toMatch(/skin color/);
  expect(localAnswer('whats in my closet', ctx).content).toMatch(/^16 pieces: five tops/);
  expect(localAnswer('im going to cry', ctx).outfits ?? []).toHaveLength(0);
});

describe('a talk that goes on', () => {
  const talk = (...said: string[]) => {
    const history: ReturnType<typeof localAnswer>[] = [];
    let last = localAnswer(said[0], ctx);
    for (const [n, q] of said.entries()) {
      last = localAnswer(q, ctx, undefined, history);
      history.push({ role: 'user', content: q, at: n } as (typeof history)[number], last);
    }
    return last.outfits!.map((o) => o.itemIds.map((id) => ctx.lookup(id)!.shape));
  };
  it('keeps the occasion when the weather comes up later', () => {
    expect(talk('wedding', 'its outside', 'in july').flat()).not.toContain('shorts');
    expect(talk('job interview', 'in the morning', 'warmer')[0]).not.toContain('jeans');
  });
  it('means it when someone says all black', () => {
    const o = localAnswer('all black', ctx).outfits![0].itemIds.map((id) => ctx.lookup(id)!);
    expect(o.every((i) => /black/i.test(i.name))).toBe(true);
  });
  it('reads past typos', () => {
    for (const q of ['waht should i waer', 'outift for werk', 'ootd']) expect(localAnswer(q, ctx).outfits?.length, q).toBeGreaterThan(0);
  });
});

it('knows the things around the clothes', () => {
  for (const q of ['what bra do i wear with a backless dress', 'how do i wear tights', 'can i mix gold and silver', 'how do i layer', 'my new shoes hurt', 'static cling', 'how many clothes do i need', 'are skinny jeans out']) expect(knowHow(q), q).toBeTruthy();
  for (const q of ['what goes with my boots', 'how many pieces do i have', 'something comfortable for walking']) expect(knowHow(q), q).toBeFalsy();
});

it('answers with the piece that was asked about', () => {
  const says = (q: string) => localAnswer(q, ctx);
  expect(says('what color goes with red').content).toMatch(/^Red goes with navy/);
  expect(says('what colors go with brown').content).toMatch(/^Brown goes with cream/);
  const shoes = says('what shoes go with my jeans');
  expect(shoes.content).toMatch(/^Your /);
  expect(new Set(shoes.outfits!.map((o) => o.itemIds.map((id) => ctx.wardrobe.find((i) => i.id === id)!).find((i) => i.category === 'shoes')?.id)).size).toBe(shoes.outfits!.length);
  for (const q of ['something with my sandals', 'whats the difference between a blazer and a suit jacket', 'im going to be on camera', 'i only have 20 dollars', 'what should i throw away', 'grey sweater with black trousers and boots', 'does my sweater match my trousers', 'how do i tie a scarf', 'how should a blazer fit', 'does this look good']) expect(says(q).content, q).not.toMatch(/beyond me/);
});

it('answers the everyday questions it used to miss', () => {
  const says = (q: string) => localAnswer(q, ctx);
  for (const q of ['any boots', 'any dark jeans?', 'what can i make', 'its windy', 'going fishing', 'is black and navy ok', 'im cold all the time']) expect(says(q).content, q).not.toMatch(/beyond me/);
  expect(says('my boss said dress nicer').content).not.toMatch(/don’t own/);
  const shoe = W.find((i) => /white .*sneaker/i.test(i.name))!;
  const week = says(`i want to wear my white sneakers all week`);
  expect(week.outfits!.length).toBeGreaterThan(3);
  expect(week.outfits!.every((o) => o.itemIds.includes(shoe.id))).toBe(true);
});

it('keeps the outfit in mind when the talk drifts', () => {
  const talk = (...said: string[]) => said.reduce<ReturnType<typeof localAnswer>[]>((h, t) => [...h, { role: 'user', content: t } as never, localAnswer(t, ctx, undefined, h)], []).filter((t) => t.role === 'assistant');
  const rain = talk('what should i wear', 'its raining', 'i dont have an umbrella', 'make it warmer');
  expect(rain[3].content).toMatch(/warm/i);
  const date = talk('date tonight', 'he likes blue', 'what about the hoodie', 'ok which shoes then');
  expect(date[1].content).toMatch(/^With blue|blue/);
  expect(date[2].outfits![0].itemIds.some((id) => ctx.lookup(id)!.shape === 'hoodie')).toBe(true);
  expect(date[3].content).toMatch(/^The .*(boots|sneakers|loafers)/);
  expect(talk('party', 'more fun')[1].outfits?.length).toBeGreaterThan(0);
});
