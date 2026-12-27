import { describe, expect, it } from 'vitest';
import { hanging, localAnswer, type AssistantContext } from './assistant';
import { CATALOG } from './data';
import { STARTER } from './store';
import { pastDay, told } from './told';

const all = [...STARTER.wardrobe, ...CATALOG];
const ctx = { wardrobe: STARTER.wardrobe, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => all.find((i) => i.id === id), canSearch: false } as unknown as AssistantContext;
const does = (q: string) => told(q, ctx)?.actions?.[0];

describe('telling Hanger about your clothes', () => {
  it('leaves out what is in the wash and brings it back', () => {
    expect(does('My jeans are in the wash')).toMatchObject({ type: 'away', away: true, itemIds: ['own-jeans'] });
    const washed = { ...ctx, wardrobe: ctx.wardrobe.map((i) => (i.id === 'own-jeans' ? { ...i, away: true } : i)) };
    expect(told('my jeans are clean again', washed)?.actions?.[0]).toMatchObject({ type: 'away', away: false, itemIds: ['own-jeans'] });
  });
  it('offers to take out what is gone, and never does it by itself', () => {
    expect(does('i sold my denim jacket')).toMatchObject({ type: 'remove', itemIds: ['own-denim-jacket'] });
    expect(does('Remove my black tee')).toMatchObject({ type: 'remove', itemIds: ['own-black-tee'] });
  });
  it('asks which one when more than one could be meant', () => {
    const a = told('my trousers are in the wash', ctx)!;
    expect(a.actions).toBeUndefined();
    expect(told(a.followUps![0], ctx)?.actions?.[0].type).toBe('away');
  });
  it('leaves questions and outfit talk alone', () => {
    for (const q of ['how do i wash my jeans', 'should i sell my hoodie', 'are my jeans clean', 'is my coat too big', 'what is in the wash', 'i lost weight', 'i wore nothing special']) expect(told(q, ctx), q).toBeUndefined();
    const first = localAnswer('what should i wear', ctx);
    expect(hanging('remove the coat', ctx, [{ role: 'user', content: 'what should i wear' }, first])).toBeUndefined();
  });
  it('dresses you again without the piece that is in the wash', () => {
    const first = localAnswer('what should i wear', ctx);
    const shoe = first.outfits![0].itemIds.map(ctx.lookup).find((i) => i!.category === 'shoes')!;
    const next = localAnswer(`my ${shoe.name.toLowerCase()} are in the wash`, ctx, undefined, [{ role: 'user', content: 'what should i wear' }, first]);
    expect(next.outfits!.length).toBeGreaterThan(0);
    expect(next.outfits!.flatMap((o) => o.itemIds)).not.toContain(shoe.id);
    expect(next.actions?.[0].type).toBe('away');
  });
  it('knows which day was meant', () => {
    const sunday = new Date('2026-12-27T12:00');
    expect(pastDay('the jeans yesterday', sunday)).toBe('2026-12-26');
    expect(pastDay('the jeans on friday', sunday)).toBe('2026-12-25');
    expect(pastDay('the jeans', sunday)).toBeUndefined();
  });
});

describe('occasions with rules of their own', () => {
  const names = (q: string, n = 0) => localAnswer(q, ctx).outfits?.[n]?.itemIds.map((id) => ctx.lookup(id)!);
  it('keeps a funeral dark, and knows it from Memorial Day and waking up', () => {
    for (const q of ['funeral', 'my grandpas wake', 'memorial service for a friend']) expect(names(q)!.some((i) => i.shape === 'coat' && /camel/i.test(i.name)), q).toBe(false);
    for (const q of ['memorial day bbq', 'what do i wear when i wake up']) expect(localAnswer(q, ctx).content, q).not.toMatch(/Dark and quiet/);
  });
  it('leaves the jeans at home for the opera', () => {
    expect(names('opera')!.some((i) => i.shape === 'jeans')).toBe(false);
  });
  it('takes a piece or a color by itself as a question', () => {
    expect(localAnswer('jeans', ctx).outfits?.length).toBeGreaterThan(0);
    expect(localAnswer('black skinny jeans', ctx).content).toMatch(/don’t own black jeans/);
    expect(localAnswer('blue', ctx).outfits?.length).toBeGreaterThan(0);
  });
});
it('answers for every color people say, swatch or not', () => {
  for (const c of ['maroon', 'khaki', 'emerald', 'olive', 'rust', 'mustard', 'cobalt', 'charcoal', 'sage', 'terracotta', 'gray', 'dark green'])
    for (const q of [c, `what goes with ${c}`, `something ${c}`, `${c} dress`, `do i own anything ${c}`, `i need ${c} shoes`, `no ${c}`, `is ${c} ok with black`]) expect(localAnswer(q, ctx).content, q).toBeTruthy();
});

it('reads temperatures the way people type them', async () => {
  const { sceneIn } = await import('./words');
  const { tidy } = await import('./talk');
  const s = (q: string) => sceneIn(tidy(q)).season;
  expect(s('is 40 degrees cold')).toBe('winter');
  expect(s('60 degrees chilly?')).toBe('spring');
  expect(s('its 30c outside')).toBe('summer');
  expect(s('30f')).toBe('winter');
  expect(s('in the low 40s')).toBe('winter');
  expect(s('minus 10 celsius')).toBe('winter');
  expect(sceneIn(tidy('0 degrees')).frozen).toBe(true);
});

it('keeps red and green apart, and lets only one thing be loud', async () => {
  const { scoreOutfit } = await import('./outfits');
  const { pieceFrom } = await import('./owned');
  const score = (s: string) => scoreOutfit(s.split(', ').map((n, k) => pieceFrom(n, `t${k}`)!), 'winter', 'any').score;
  const rest = 'navy coat, blue jeans, white sneakers';
  expect(score(`${rest}, red sweater, green beanie`)).toBeLessThan(score(`${rest}, red sweater, grey beanie`) - 0.1);
  expect(score(`${rest}, orange sweater, purple scarf`)).toBeLessThan(score(`${rest}, orange sweater, navy scarf`));
});

it('knows errands from exercise and a book club from a night club', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'black tee, black trousers, black loafers, grey sweater, blue jeans, white sneakers, grey joggers, camel coat'.split(', ').map((n, k) => pieceFrom(n, `b${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  expect(localAnswer('running errands', ctx).content).not.toMatch(/sports/);
  const black = localAnswer('all black party', ctx).outfits![0].itemIds;
  for (const n of ['b0', 'b1', 'b2']) expect(black).toContain(n);
});

it('says something about these pieces, and not the same line twice in a row', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'cream sweater, black trousers, blue jeans, white sneakers, black loafers, camel coat, white shirt'.split(', ').map((n, k) => pieceFrom(n, `s${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  const history: never[] = [];
  const heard: string[] = [];
  for (const q of ['what should i wear', 'date tonight', 'brunch tomorrow', 'dinner with friends']) {
    const a = localAnswer(q, ctx, undefined, history);
    history.push({ role: 'user', content: q } as never, a as never);
    heard.push(a.content);
  }
  expect(new Set(heard).size).toBe(4);
});

it('gives a straight yes or no on buying something', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'cream sweater, white tee, black trousers, blue jeans, white sneakers, black loafers, camel coat, white shirt, grey hoodie'.split(', ').map((n, k) => pieceFrom(n, `s${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  expect(localAnswer('do i need another white tee', ctx).content).toMatch(/skip it. Your white tee/);
  expect(localAnswer('should i buy green trousers', ctx).content).toMatch(/^(Yes|Only if)/);
});

it('remembers what was ruled out when the weather comes up', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'cream sweater, white tee, black trousers, blue jeans, white sneakers, brown boots, camel coat, white shirt, grey hoodie'.split(', ').map((n, k) => pieceFrom(n, `s${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  const history: never[] = [];
  const ask = (q: string) => {
    const a = localAnswer(q, ctx, undefined, history);
    history.push({ role: 'user', content: q } as never, a as never);
    return a;
  };
  ask('date tonight');
  ask('without the sweater');
  expect(ask('what if it rains').outfits!.flatMap((o) => o.itemIds)).not.toContain('s0');
  expect(ask('i wore it').actions?.[0].type).toBe('wear');
});

it('knows the looks people ask for by name', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'grey hoodie, white tee, black trousers, blue jeans, white sneakers, black loafers, camel coat, cream sweater, black beanie'.split(', ').map((n, k) => pieceFrom(n, `s${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  const first = (q: string) => localAnswer(q, ctx).outfits![0].itemIds;
  expect(first('old money')).toContain('s5');
  expect(first('old money')).not.toContain('s0');
  expect(first('streetwear')).toContain('s4');
  expect(localAnswer('dark academia', ctx).content).toMatch(/^Dark academia/);
});

it('dresses for the forecast when it knows the city, and only for today', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const { dayKey } = await import('./outfits');
  const own = 'cream sweater, white tee, black trousers, olive shorts, white sneakers, brown boots, camel coat, white shirt'.split(', ').map((n, k) => pieceFrom(n, `s${k}`)!);
  const base = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false };
  const hot = { ...base, forecast: { [dayKey()]: { high: 31, low: 24, code: 0, rainChance: 0, label: 'Clear' } } } as never;
  const wet = { ...base, forecast: { [dayKey()]: { high: 6, low: 2, code: 61, rainChance: 90, label: 'Rain' } } } as never;
  const q = 'what should i wear';
  const a = localAnswer(q, hot);
  expect(a.content).toMatch(/^It’s (88|31)° and clear today/);
  expect(a.outfits![0].itemIds).not.toContain('s6');
  expect(localAnswer('and for dinner', hot, undefined, [{ role: 'user', content: q }, a] as never).content).not.toMatch(/and clear today/);
  expect(localAnswer(q, wet).outfits![0].itemIds).toContain('s6');
  expect(localAnswer('what should i wear on friday', hot).content).not.toMatch(/today/);
  const soon = new Date();
  soon.setDate(soon.getDate() + 1);
  const later = { ...base, forecast: { [dayKey(soon)]: { high: 6, low: 2, code: 61, rainChance: 90, label: 'Rain' } } } as never;
  expect(localAnswer('what should i wear tomorrow', later).content).toMatch(/^It’ll be (43|6)° and rainy tomorrow/);
  expect(localAnswer(q, later).content).not.toMatch(/rainy/);
  expect(localAnswer('whats the weather', wet).content).toMatch(/rainy today/);
  expect(localAnswer('do i need a jacket', hot).content).toMatch(/^Not today/);
});

it('says when the piece you ask about is missing, once and without contradicting itself', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'navy blazer, white shirt, grey trousers, chinos, brown loafers, white sneakers, grey tee'.split(', ').map((n, k) => pieceFrom(n, `m${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  expect(localAnswer('which tie with the navy blazer', ctx).content).toMatch(/^You don’t own a tie yet/);
  expect(localAnswer('which shoes with the grey trousers', ctx).content).not.toMatch(/don’t own/);
  expect(localAnswer('which coat for work', ctx).content).not.toMatch(/don’t own.*You have one/);
  expect(localAnswer('do i need an umbrella', ctx).content).toMatch(/forecast/);
});

it('surprises with a different outfit from the usual one', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'camel coat, denim jacket, grey sweater, charcoal hoodie, white tee, blue jeans, beige chinos, black trousers, brown boots, white sneakers'.split(', ').map((n, k) => pieceFrom(n, `u${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  const usual = localAnswer('what should i wear', ctx).outfits![0].itemIds;
  const other = localAnswer('surprise me', ctx);
  expect([...other.outfits![0].itemIds].sort()).not.toEqual([...usual].sort());
  expect(other.content).toMatch(/may not have tried/);
  expect(localAnswer('roast my closet', ctx).content).toMatch(/wear most of it/);
  expect(localAnswer('que me pongo hoy', ctx).outfits?.length).toBeGreaterThan(0);
});

it('understands where you live, and nothing that only sounds like it', async () => {
  const { cityIn } = await import('./assistant');
  expect(cityIn('i live in boston')).toBe('Boston');
  expect(cityIn('I’m based in new york city')).toBe('New York');
  expect(cityIn('my city is são paulo')).toBe('São Paulo');
  expect(cityIn('set my city to Istanbul.')).toBe('Istanbul');
  for (const q of ['i live in jeans', 'i live in a cold place', 'what do people wear in boston', 'i live in my sweats', 'i am staying in tonight', 'im from work']) expect(cityIn(q), q).toBeUndefined();
});

it('answers everyday care questions about the thing asked, not with an outfit', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'grey sweater, white shirt, blue jeans, black trousers, brown boots'.split(', ').map((n, k) => pieceFrom(n, `c${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  for (const [q, re] of [['coffee on my shirt', /cold water/], ['how many times can i wear jeans before washing', /wears/], ['how to iron a shirt', /Collar/], ['i shrunk my sweater', /conditioner/], ['jeans too tight', /waist/], ['should my belt match my shoes', /belt/]] as [string, RegExp][]) {
    const a = localAnswer(q, ctx);
    expect(a.content, q).toMatch(re);
    expect(a.outfits ?? [], q).toHaveLength(0);
  }
});

it('praise followed by a wish does the wish', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'camel coat, grey sweater, white shirt, blue jeans, black trousers, brown boots, white sneakers'.split(', ').map((n, k) => pieceFrom(n, `p${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  const a = localAnswer('what should i wear', ctx);
  const h = [{ role: 'user', content: 'what should i wear' }, a] as never;
  for (const [q, type] of [['love it, save it', 'save'], ['great, i’ll wear it', 'wear'], ['perfect, plan it for friday', 'plan']]) expect(localAnswer(q, ctx, undefined, h).actions?.[0].type, q).toBe(type);
  expect(localAnswer('is this app free', ctx).content).toMatch(/^Free/);
  expect(localAnswer('how do you pick outfits', ctx).outfits).toBeUndefined();
});

it('shows your things instead of listing them, and packs for the place', async () => {
  const { localAnswer } = await import('./assistant');
  const { pieceFrom } = await import('./owned');
  const own = 'camel coat, grey sweater, white tee, black tee, white shirt, blue jeans, olive shorts, chinos, brown boots, white sneakers'.split(', ').map((n, k) => pieceFrom(n, `s${k}`)!);
  const ctx = { wardrobe: own, shop: [], wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => own.find((i) => i.id === id), canSearch: false } as never;
  expect(localAnswer('show me my shoes', ctx).pieces).toEqual(['s8', 's9']);
  const warm = localAnswer('what should i pack for 4 days in Miami', ctx);
  expect(warm.pieces).not.toContain('s0');
  expect(warm.pieces).toContain('s6');
  expect(warm.content).toMatch(/4 days in Miami.*warm weather/);
  expect(warm.actions?.[0]).toMatchObject({ to: 'pack', pack: { days: 4, season: 'summer' } });
  expect(localAnswer('packing for a ski trip', ctx).pieces).toContain('s0');
});

it('hangs what they own, and not what a story happens to mention', () => {
  for (const q of ['i have a photo in a hat', 'i have the same shirt as him', 'i bought a dress but it doesnt fit', 'i have a black tie event', 'i have heels on right now', 'i have jeans in every size', 'i only have one coat']) expect(hanging(q, ctx), q).toBeUndefined();
  for (const q of ['i have a red party dress', 'i just got a navy coat', 'i have a sweater in green', 'i own a silk dress and gold sandals']) expect(hanging(q, ctx)?.content, q).toMatch(/^Got it|new pieces/);
});

it('never takes out a piece of another cloth', () => {
  for (const q of ['delete my leather jacket', 'my canvas sneakers are in the wash', 'i sold my denim coat', 'i wore my leather jacket yesterday']) expect(localAnswer(q, ctx).actions ?? [], q).toEqual([]);
  expect(localAnswer('delete my denim jacket', ctx).actions?.[0].type).toBe('remove');
});
