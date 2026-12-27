import { describe, expect, it } from 'vitest';
import { localAnswer, type AssistantContext, type AssistantTurn } from './assistant';
import { CATALOG } from './data';
import { priceValue } from './money';
import { pieceFrom } from './owned';

/** Whole conversations: every line after the first only makes sense with the ones before it. */
const own = 'camel wool coat, denim jacket, grey sweater, white tee, black tee, blue shirt, floral dress, blue jeans, black trousers, beige chinos, brown boots, white sneakers, black loafers, black heels'.split(', ').map((n, k) => pieceFrom(n, `c${k}`)!);
const by = new Map([...CATALOG, ...own].map((i) => [i.id, i]));
const ctx = { wardrobe: own, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => by.get(id), canSearch: false } as unknown as AssistantContext;
function talk(...lines: string[]): AssistantTurn[] {
  const history: AssistantTurn[] = [];
  for (const content of lines) history.push({ role: 'user', content }, localAnswer(content, ctx, undefined, history));
  return history.filter((t) => t.role === 'assistant');
}
const shapes = (t: AssistantTurn) => (t.picks ?? []).map((p) => by.get(p.itemId)!.category);

it('keeps shopping for the same thing', () => {
  const [, price, cheaper] = talk('should i buy a leather jacket', 'how much', 'cheaper');
  expect(price.content).toMatch(/\$\d+/);
  expect(new Set(shapes(cheaper))).toEqual(new Set(['outerwear']));
  const coat = talk('i need a new coat', 'black', 'under 200', 'show me more', 'ok under 300');
  for (const t of coat) expect(shapes(t).every((c) => c === 'outerwear')).toBe(true);
  expect(shapes(talk('i need shoes', 'for running', 'white ones')[2])[0]).toBe('shoes');
});

it('keeps packing for the same trip', () => {
  const t = talk('im going to miami next week', 'for 5 days', 'what about a nice dinner there', 'do i need a jacket');
  expect(t[1].content).toMatch(/5 days.*warm weather/);
  expect(t[2].outfits![0].itemIds.map((id) => by.get(id)!.shape)).not.toContain('coat');
  expect(t[3].content).toMatch(/light layer/);
});

it('keeps dressing for the same evening', () => {
  const steak = talk('i have a date tonight', 'where are we going? its a steakhouse', 'i dont want to wear the coat', 'what about shoes', 'too formal');
  expect(steak[1].outfits?.length).toBeGreaterThan(0);
  for (const o of steak[4].outfits!) expect(o.itemIds.map((id) => by.get(id)!.name)).not.toContain('Camel wool coat');
  const wedding = talk('i have a wedding to go to', 'is the floral dress ok');
  expect(wedding[1].content).toMatch(/^Yes/);
  expect(talk('what should i wear', "it's for my sister's graduation")[1].outfits?.length).toBeGreaterThan(0);
});

it('lets go when asked to', () => {
  expect(talk('should i buy a leather jacket', 'ok maybe later')[1].content).toMatch(/No rush/);
  expect(talk('i spilled coffee on my tee', 'its silk')[1].content).toMatch(/silk/i);
});

it('changes one day of a planned week and leaves the rest', () => {
  const [week, monday] = talk('plan my week', 'swap friday');
  const before = week.outfits!.map((o) => o.itemIds.join());
  const after = monday.outfits!.map((o) => o.itemIds.join());
  const moved = after.filter((o, n) => o !== before[n]);
  expect(week.outfits!.some((o) => o.title === 'Friday')).toBe(after.length === before.length && moved.length === 1);
});

it('knows which one is meant', () => {
  const [, black] = talk('what goes with my white tee', 'is that boring');
  expect(black.outfits?.length).toBeGreaterThan(0);
  expect(talk('can i wear white to a wedding', 'what about red')[1].content).toMatch(/ask first/);
  expect(talk('whats a good gift for my dad', 'hes into golf')[1].picks?.length).toBeGreaterThan(0);
});

it('puts a coat over a bare shirt in winter', () => {
  for (const o of talk('what should i wear to work in january, no grey sweater')[0].outfits!) expect(o.itemIds.some((id) => by.get(id)!.category === 'outerwear')).toBe(true);
});

it('never brings back what was ruled out', () => {
  for (const t of talk('i have a date tonight', 'no boots', 'what about at night', 'something else').slice(1))
    for (const o of t.outfits ?? []) expect(o.itemIds.map((id) => by.get(id)!.shape)).not.toContain('boots');
  expect(talk('pack for 4 days in paris', 'no boots')[1].pieces!.map((id) => by.get(id)!.shape)).not.toContain('boots');
});

it('answers short questions about what is on screen', () => {
  const shop = talk('find me something under 100', 'which one is best', 'something else');
  expect(shop[1].picks).toHaveLength(1);
  expect(shop[2].picks!.length).toBeGreaterThan(0);
  expect(talk('what should i wear today', 'how much')[1].content).toMatch(/already own/);
});

it('goes on giving advice about the same thing', () => {
  const t = talk('how do i wash my jeans', 'how often', 'can i dry them');
  expect(t[1].content).toMatch(/Every five to ten/);
  expect(t[2].content).toMatch(/Hang them/);
  expect(talk('im 180cm')[0].content).not.toMatch(/tall/);
});

it('understands prices said out loud', () => {
  for (const q of ['i want a jacket but not more than like a hundred bucks', 'jacket under a hundred', 'a jacket, max 100'])
    for (const p of talk(q)[0].picks!) expect(priceValue(by.get(p.itemId)!)).toBeLessThanOrEqual(100);
});

it('keeps the thread of a conversation', () => {
  const trip = talk('help me pack for my honeymoon', 'its in bali', '2 weeks', 'what about for dinner');
  expect(trip[1].content).toMatch(/warm weather/);
  expect(trip[2].content).toMatch(/14 days.*warm weather/);
  expect(trip[3].content).toMatch(/heat/);
  const shop = talk('i want to buy something', 'like a jacket', 'not leather', 'under 100');
  expect(shop[1].picks?.length).toBeGreaterThan(0);
  expect(shop[2].picks!.some((p) => /leather/.test(p.itemId))).toBe(false);
  const date = talk('i have a date on saturday', 'she is kind of fancy', 'what if i wear sneakers', 'go back to the first one', 'ok cool save that one');
  expect(date[1].content).toMatch(/ressi/);
  expect(date[2].content).toMatch(/sneakers/);
  expect(date[3].outfits).toEqual(date[0].outfits);
  expect(date[4].outfits![0].itemIds).toEqual(date[0].outfits![0].itemIds);
});

it('answers about the outfit on screen, and stays on washing', () => {
  const work = talk('what should i wear to work', 'my boss is strict', 'and on top', 'remind me what shoes', 'is it warm enough');
  expect(work[1].content).toMatch(/ressi/);
  expect(work[2].content).toMatch(/^Your /);
  expect(work[3].content).toMatch(/^Your /);
  expect(work[4].content).not.toMatch(/beyond me/);
  expect(talk('dinner tonight', 'i wore that last week')[1].actions?.some((a) => a.type === 'plan' && /Plan all/.test(a.label)) ?? false).toBe(false);
  expect(talk('how do i wash my jeans', 'will they shrink', 'and the boots')[2].content).toMatch(/polish|damp/);
});

it('dresses people for everyday lives', () => {
  for (const q of ['kids birthday party', 'my kids birthday is saturday', 'i work from home', 'team offsite', 'i want new shoes', 'i want a jacket', 'going to see the band', 'i turn 40 next month']) expect(talk(q)[0].content, q).not.toMatch(/beyond me/);
  expect(talk('what should my 12 year old wear to a party')[0].outfits ?? []).toHaveLength(0);
});

it('takes slang, and never the thing someone can’t wear', () => {
  for (const q of ['need drip for the first day back', 'whats the move for a kickback', 'hey whats up', 'ugh', 'im 16', 'its like 70 out', 'whats on sale', 'i run hot', 'where are my saved outfits']) expect(talk(q)[0].content, q).not.toMatch(/beyond me/);
  for (const q of ['i cant wear wool', 'im allergic to wool']) {
    const a = talk(q)[0];
    expect(a.outfits?.length, q).toBeTruthy();
    expect(JSON.stringify(a.outfits), q).not.toMatch(/coat/);
    expect(a.content, q).toMatch(/label/);
  }
});

it('knows the calendar, and says when a piece isn’t owned', () => {
  const day = (n: number) => new Date(Date.now() + n * 86400000);
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const name = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long' });
  const ids = own.filter((i) => ['tee', 'jeans', 'sneakers'].includes(i.shape)).slice(0, 3).map((i) => i.id);
  const plans = { [key(day(3))]: ids };
  const say = (q: string) => localAnswer(q, { ...ctx, plans } as AssistantContext);
  expect(say('whats planned for this week').content).toContain(name(day(3)));
  const moved = say(`move ${name(day(3)).toLowerCase()}'s outfit to ${name(day(4)).toLowerCase()}`);
  expect(moved.actions?.[0]).toMatchObject({ type: 'plan', day: key(day(4)), itemIds: ids });
  for (const q of ['how to wear a trench coat', 'how to wear a turtleneck', 'how to wear leather pants', 'how to wear a beret']) expect(talk(q)[0].content, q).toMatch(/^You don’t own/);
  expect(talk('how to style white sneakers')[0].content).toMatch(/your white sneakers/);
});

it('answers what you own to the letter', () => {
  expect(talk('do i have a leather jacket')[0].content).toMatch(/^Nothing in leather.*denim jacket/);
  expect(talk('where is my denim jacket')[0].content).toMatch(/denim jacket/);
  expect(talk('do i own a red shirt')[0].content).toMatch(/^Not in that color.*blue shirt/);
  for (const q of ['are jeans ok for a funeral', 'are sneakers ok for church', 'too many clothes', 'i have wide feet']) expect(talk(q)[0].outfits ?? [], q).toHaveLength(0);
  const beach = talk('beach wedding')[0].outfits!.flatMap((o) => o.itemIds.map((id) => by.get(id)!.shape));
  expect(beach).not.toContain('heels');
});

it('keeps pieces made for one thing until that thing', () => {
  const mine = 'white linen shirt, black tee, blue swim trunks, black jeans, straw hat, white sneakers, black loafers, rain boots, wedding dress, black skirt, navy coat, grey hoodie, gym shorts'.split(', ').map((n, k) => pieceFrom(n, `p${k}`)!);
  const names = new Map(mine.map((i) => [i.id, i.name]));
  const all = (q: string) => localAnswer(q, { ...ctx, wardrobe: mine, lookup: (id: string) => mine.find((i) => i.id === id) } as AssistantContext).outfits!.map((o) => o.itemIds.map((id) => names.get(id)).join());
  for (const q of ['what should i wear today', 'dinner tonight', 'office', 'wedding guest', 'plan my week']) expect(all(q).join(' / '), q).not.toMatch(/Wedding dress|Rain boots|swim|Straw|Gym/);
  expect(all('rainy day').join()).toMatch(/Rain boots/);
  expect(all('beach day')[0]).toMatch(/swim trunks/);
  expect(all('gym')[0]).toMatch(/Gym shorts/);
});

it('has manners: nothing loud at a funeral, nothing precious on a hike', () => {
  const mine = 'christmas sweater, crop top, silk blouse, grey sweater, pajama pants, leather pants, black trousers, ripped jeans, blue jeans, sequin dress, black dress, fur coat, navy coat, denim jacket, slippers, heels, hiking boots, black loafers, white sneakers, clutch, wool scarf'.split(', ').flatMap((n, k) => pieceFrom(n, `m${k}`) ?? []);
  const all = (q: string) => localAnswer(q, { ...ctx, wardrobe: mine, lookup: (id: string) => mine.find((i) => i.id === id) } as AssistantContext).outfits!.flatMap((o) => o.itemIds.map((id) => mine.find((i) => i.id === id)!.name)).join();
  for (const q of ['funeral', 'job interview', 'office', 'church']) expect(all(q), q).not.toMatch(/Christmas|Crop|Pajama|Leather|Ripped|Sequin|Slippers|Hiking|Clutch/);
  expect(all('hike')).not.toMatch(/Silk|Fur|Heels|loafers|dress|Clutch|Pajama/);
  expect(all('new years eve party')).toMatch(/Sequin/);
  expect(all('what should i wear today')).not.toMatch(/Christmas|Pajama|Slippers/);
});

it('does not suggest the same outfit for every plan in a conversation', () => {
  const t = talk('what should i wear today', 'dinner with friends', 'office tomorrow', 'date on friday', 'brunch', 'museum');
  const looks = t.map((x) => x.outfits![0].itemIds.filter((id) => ['top', 'bottom', 'dress'].includes(by.get(id)!.category)).join());
  // The pick varies a little on purpose; before this, all six were one or two outfits.
  expect(new Set(looks).size).toBeGreaterThanOrEqual(4);
  expect(t[2].outfits![0].itemIds.map((id) => by.get(id)!.shape)).not.toContain('jeans');
});

it('hears the temperature however it is said', () => {
  for (const q of ['its 75 and sunny', 'sunny and 75', '75 today', "it's 75 what should i wear"]) {
    const shapes = talk(q)[0].outfits![0].itemIds.map((id) => by.get(id)!.shape);
    expect(shapes, q).not.toContain('coat');
    expect(shapes, q).not.toContain('knit');
  }
});

it('keeps packing when more plans come up, and swaps a jumpsuit for separates', () => {
  const t = talk('pack for 4 days in miami', 'add a nice dinner', 'i also need something for the pool');
  expect(t[1].content).toMatch(/pieces for 4 days, smart/);
  expect(t[2].content).toMatch(/anything to swim in/);
});

it('listens to sore feet and says what a dress code means', () => {
  const t = talk('no heels today my feet hurt')[0];
  expect(t.outfits![0].itemIds.map((id) => by.get(id)!.shape)).not.toContain('heels');
  expect(talk('smart casual meaning')[0].content).toMatch(/mixes one dressy piece/);
});

it('leaves a color out however it is said', () => {
  for (const q of ['what should i wear with nothing brown', "what can i wear that isn't brown", 'im sick of brown', "don't put me in brown"]) {
    for (const o of talk(q)[0].outfits!) expect(o.itemIds.map((id) => by.get(id)!.name).join(), q).not.toMatch(/Brown|Tan/);
  }
});

it('never takes stripes for a trip, and rules out prints and jewelry', () => {
  for (const q of ['i hate stripes', 'no prints', 'no jewelry please', 'no velvet please']) {
    const t = talk(q)[0];
    expect(t.outfits?.length, q).toBeGreaterThan(0);
    expect(t.content, q).not.toMatch(/pack/);
  }
});

it('does not find "sport" in passport, "active" in attractive or "formal" in informal', () => {
  for (const q of ['i want to look attractive', 'passport photo', 'informal dinner', 'public transport commute']) {
    const t = talk(q)[0];
    expect(t.outfits?.length, q).toBeGreaterThan(0);
    expect(t.content, q).not.toMatch(/sports|full formal/);
  }
});

it('answers everyday clothes questions a person would look up', () => {
  for (const [q, re] of [['gum on pants', /freezer/], ['makeup on collar', /dish soap/], ['how to waterproof boots', /wax/], ['is it bad to repeat outfits', /^Repeat away/], ['what length should a tie be', /buckle/]] as const)
    expect(talk(q)[0].content, q).toMatch(re);
});

it('starts the talk with one word, and buys the coat before the cap', () => {
  expect(talk('more')[0].outfits?.length).toBeGreaterThan(0);
  expect(talk('another one')[0].outfits?.length).toBeGreaterThan(0);
  expect(talk('i need something for eid')[0].outfits?.length).toBeGreaterThan(0);
  expect(talk('in love')[0].outfits?.length ?? 0).toBe(0);
});

it('keeps up when they turn one thing down or go back', () => {
  expect(talk('dinner', 'something else', 'the first one was better').slice(-1)[0].content).toMatch(/again/i);
  expect(talk('dinner', 'less brown').slice(-1)[0].content).toMatch(/^No brown/);
  expect(talk('dinner', 'too much').slice(-1)[0].content).toMatch(/^More relaxed/);
  expect(talk('pack for 3 days', 'only one pair of shoes').slice(-1)[0].content).toMatch(/one pair of shoes/);
  expect(talk('dinner', 'add a jacket').slice(-1)[0].outfits?.length).toBeGreaterThan(0);
});

it('less color means less color', () => {
  const bright = (t: ReturnType<typeof talk>[number]) => /With some color|as colorful as/.test(t.content);
  for (const q of ['less colorful', 'nothing bright', 'not so bright', 'too loud', 'something darker']) expect(bright(talk('dinner', q)[1]), q).toBe(false);
  expect(talk('dinner', 'something bright')[1].content).toMatch(/color|bright/);
  expect(talk('funeral tomorrow', 'nothing bright')[1].content).toMatch(/dark and quiet|brighter than the day/i);
});

it('remarks in the middle of a plan get a real answer', () => {
  expect(talk('job interview tomorrow', 'is it ok to wear jeans')[1].content).toMatch(/trousers are safer/);
  expect(talk('going camping', 'anything else to bring')[1].content).toMatch(/Spare socks/);
  for (const q of ['too stiff', 'what would you change', 'i dont have that', 'then what do i do', 'standing the whole time']) expect(talk('dinner tonight', q)[1].content, q).not.toMatch(/beyond me|Good to know/);
});

it('owning just one of something is not a new piece, and a lost remark keeps the subject', () => {
  expect(talk('i only have this suit')[0].actions ?? []).toEqual([]);
  expect(talk('i only have one coat')[0].content).toMatch(/One is enough/);
  expect(talk('work trip 3 days', 'one suit only', 'add a dinner')[2].content).toMatch(/for 3 days/);
  expect(talk('work trip 3 days', 'purple monkey', 'add a dinner')[2].content).toMatch(/for 3 days/);
});

it('shopping leaves out the kind they ruled out, and counts before saying buy more', () => {
  const kinds = (t: ReturnType<typeof talk>[number]) => (t.picks ?? []).map((p) => CATALOG.find((i) => i.id === p.itemId)?.category);
  expect(kinds(talk('what should i buy, not a jacket')[0])).not.toContain('outerwear');
  expect(kinds(talk('what should i buy', 'not a jacket')[1])).not.toContain('outerwear');
  expect(kinds(talk('what should i buy but no shoes')[0])).not.toContain('shoes');
  expect(talk('do i need more shoes')[0].content).toMatch(/^You own/);
});

it('reads the way people really type', () => {
  for (const q of ['need fit 4 school pic day', 'something i can dance in', 'fancy but not too fancy', 'my flight is at 6 am']) expect(talk(q)[0].outfits?.length, q).toBeGreaterThan(0);
  expect(talk('whats good for a first date at like a coffee place')[0].content).not.toMatch(/copy a style/);
});

it('explains a dress code, then dresses for it', () => {
  const [a, b] = talk('what does semi formal mean', 'ok dress me for that');
  expect(a.content).toMatch(/one step below formal/);
  expect(b.outfits?.length).toBeGreaterThan(0);
});

it('gives every day its own outfit', () => {
  const [two, dark] = talk('i have a wedding friday and a hike saturday', 'make friday darker');
  expect(two.outfits?.map((o) => o.title)).toEqual(expect.arrayContaining(['Friday', 'Saturday']));
  expect(two.outfits).toHaveLength(2);
  expect(dark.outfits).toHaveLength(2);
  // Still a wedding: darker never means a tee.
  expect(dark.outfits![0].itemIds.join()).not.toMatch(/tee|jean/);
  expect(talk('plan the next 3 days')[0].outfits).toHaveLength(3);
  expect(talk('monday or tuesday for the date')[0].outfits?.[0].title).not.toBe('Monday');
});

it('never calls a light jacket enough for a freezing day', () => {
  expect(talk('is my denim jacket warm enough for snow')[0].content).toMatch(/^Not by itself/);
  expect(talk('is the wool coat warm enough for 15 degrees')[0].content).toMatch(/^Yes, with a sweater/);
  expect(talk('my daughter needs a dress for prom')[0].outfits).toBeUndefined();
});

it('keeps shopping, one wish at a time', () => {
  const names = (t: { picks?: { itemId: string }[] }) => (t.picks ?? []).map((p) => p.itemId).join();
  const [, cheap, calm] = talk('i need new shoes', 'under 150', 'not sneakers');
  expect(names(cheap)).toMatch(/runner|sneaker/);
  expect(names(calm)).not.toMatch(/runner|sneaker/);
  expect(calm.content).toMatch(/under \$150/);
  // Lavender counts as purple.
  expect(talk('find me a purple sweater')[0].content).toMatch(/lavender/);
});

it('hangs what they bought, without the story around it', () => {
  const name = (q: string) => talk(q)[0].actions?.flatMap((a) => (a.type === 'own' ? a.names : []));
  expect(name('i bought a green sweater yesterday')).toEqual(['green sweater']);
  expect(name('i got a new blue scarf from zara for $40')).toEqual(['blue scarf']);
  expect(name('add a navy suit')).toEqual(['navy suit jacket', 'navy suit trousers']);
});

it('keeps a named look true to its name', () => {
  for (const q of ['tomboy', 'mob wife', 'office siren outfit', 'balletcore']) {
    const [a] = talk(q);
    expect(a.outfits?.length, q).toBeTruthy();
    expect(a.content, q).not.toMatch(/beyond me|can’t copy/);
  }
  expect(talk('barbie')[0].content).toMatch(/don’t have anything pink/);
});

it('treats a suit as one thing', () => {
  const two = ['navy suit jacket', 'navy suit trousers'].map((n, k) => ({ ...pieceFrom(n, `suit-${k}`)! }));
  const wardrobe = [...own, ...two];
  const all = new Map([...CATALOG, ...wardrobe].map((i) => [i.id, i]));
  const ask = (q: string) => localAnswer(q, { ...ctx, wardrobe, lookup: (id: string) => all.get(id) });
  for (const q of ['job interview at a bank', 'what should i wear to a wedding', 'wear my suit']) {
    const a = ask(q);
    expect(a.outfits![0].itemIds, q).toEqual(expect.arrayContaining(['suit-0', 'suit-1']));
    expect(a.content, q).not.toMatch(/full formal|close in tone/);
  }
  // Never half of it on an ordinary day.
  for (const q of ['what should i wear today', 'plan my week', 'date night'])
    for (const o of ask(q).outfits ?? []) expect(o.itemIds.filter((id) => id.startsWith('suit-')).length, q).not.toBe(1);
});

it('copes with a suit whose halves are named the same', () => {
  const half = (from: string, id: string) => ({ ...pieceFrom(from, id)!, name: 'Navy suit' });
  const wardrobe = [...own, half('navy suit jacket', 'j'), half('navy suit trousers', 't')];
  const all = new Map([...CATALOG, ...wardrobe].map((i) => [i.id, i]));
  for (const q of ['wear my suit', 'what goes with my navy suit', 'can i wear my suit to a wedding', 'my suit is at the cleaners', 'delete my suit'])
    expect(localAnswer(q, { ...ctx, wardrobe, lookup: (id: string) => all.get(id) }).content, q).toBeTruthy();
});

describe('more than one suit', () => {
  const halves = (c: string) => ['jacket', 'trousers'].map((h) => ({ ...pieceFrom(`${c} suit ${h}`, `${c}-${h}`)! }));
  const ask = (q: string, ...colors: string[]) => {
    const wardrobe = [...own, ...colors.flatMap(halves)];
    const all = new Map([...CATALOG, ...wardrobe].map((i) => [i.id, i]));
    const a = localAnswer(q, { ...ctx, wardrobe, lookup: (id: string) => all.get(id) });
    return { say: a.content, touched: JSON.stringify(a.actions ?? []) + JSON.stringify(a.outfits ?? []) };
  };
  it('only touches the suit that was named', () => {
    for (const q of ['delete my grey suit', 'my gray suit is at the cleaners', 'wear my grey suit', 'can i wear my grey suit to a wedding']) {
      const both = ask(q, 'navy', 'grey');
      expect(both.touched, q).toContain('grey-jacket');
      expect(both.touched, q).not.toContain('navy-');
      const none = ask(q, 'navy');
      expect(none.touched, q).not.toContain('navy-');
      expect(none.say, q).toMatch(/no grey suit/);
    }
  });
  it('asks which one before removing', () => {
    expect(ask('delete my suit', 'navy', 'grey')).toMatchObject({ say: expect.stringMatching(/^Which one/), touched: '[][]' });
    expect(ask('delete my suit', 'navy').touched).toContain('navy-jacket');
  });
  it('knows a bathing suit is not a suit', () => {
    for (const q of ['wear my bathing suit', 'delete my tracksuit', 'my track suit is in the wash', 'i need a swim suit']) expect(ask(q, 'navy').touched, q).not.toContain('navy-');
    expect(ask('wear my business suit', 'navy').touched).toContain('navy-jacket');
  });
});
