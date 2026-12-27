import { describe, expect, it } from 'vitest';
import { namesIn, pieceFrom, saidToOwn, listIn } from './owned';
import { STARTER } from './store';

describe('telling Hanger what you own', () => {
  it('reads a list of clothes', () => {
    expect(namesIn('I own a white tee, blue jeans and black boots')).toEqual(['white tee', 'blue jeans', 'black boots']);
    expect(namesIn('i just bought a navy blazer')).toEqual(['navy blazer']);
    expect(namesIn('Add a red scarf to my closet')).toEqual(['red scarf']);
    expect(namesIn('i have a black and white shirt and two pairs of grey sweatpants')).toEqual(['black and white shirt', 'grey sweatpants']);
    expect(namesIn('I’ve got a green dress + gold heels')).toEqual(['green dress', 'gold heels']);
    expect(namesIn('my mom gave me a green sweater for christmas')).toEqual(['green sweater']);
    expect(namesIn('i own a black suit')).toEqual(['black suit jacket', 'black suit trousers']);
  });
  it('leaves plans, questions and stories alone', () => {
    for (const q of ['i have a date tonight', 'i have a wedding on saturday', 'i have nothing to wear', 'i have black boots, what goes with them', 'do i have a white tee', 'i have a hole in my jeans', 'i have to buy a coat', 'i got a stain on my shirt', 'what do i have', 'i have big feet', 'add a pop of color', 'i have a red dress and need shoes', 'i got a job'])
      expect(namesIn(q), q).toBeUndefined();
  });
  it('makes a piece with the right kind and color', () => {
    expect(pieceFrom('blue jeans', 'a')).toMatchObject({ shape: 'jeans', name: 'Blue jeans', category: 'bottom' });
    expect(pieceFrom('gold hoops', 'a')?.shape).toBe('jewelry');
  });
  it('does not add twice what already hangs there, unless it is new', () => {
    expect(saidToOwn('i own a white tee and a red scarf', STARTER.wardrobe)).toMatchObject({ add: ['red scarf'], have: ['white tee'] });
    expect(saidToOwn('i just bought a white tee', STARTER.wardrobe)?.add).toEqual(['white tee']);
  });
});

it('reads a pasted list, and says which parts it does not know', async () => {
  const { listIn, namesIn } = await import('./owned');
  expect(listIn('- White tee\n- Blue jeans\n\n3. black boots').names).toEqual(['white tee', 'blue jeans', 'black boots']);
  expect(listIn('I have a white tee, a zorblax and blue jeans')).toMatchObject({ names: ['white tee'] });
  expect(listIn('white tee, zorblax, blue jeans')).toEqual({ names: ['white tee', 'blue jeans'], unknown: ['zorblax'] });
  expect(namesIn('I own:\nwhite tee\nblue jeans')).toEqual(['white tee', 'blue jeans']);
});

it('puts a hijab with every outfit, in any season and on every trip day', async () => {
  const { generateOutfits } = await import('./outfits');
  const { planTrip } = await import('./pack');
  const own = 'white tee, black abaya, blue jeans, black trousers, white sneakers, black flats, white hijab, camel hijab, black cap, navy coat, cream sweater, blue shirt'.split(', ').map((n, k) => pieceFrom(n, `p${k}`)!);
  for (const season of ['summer', 'winter'] as const) {
    const looks = generateOutfits(own, { season, seed: 3, nearSeason: true });
    expect(looks.length).toBeGreaterThan(0);
    for (const o of looks) expect(o.items.some((i) => /hijab/.test(i.name)), season).toBe(true);
  }
  const trip = planTrip(own, { days: 3, season: 'summer', occasions: ['casual'], capacity: 'carry-on' } as never);
  for (const d of trip!.days) expect(d.items.some((i) => /hijab/.test(i.name))).toBe(true);
});

it('takes a matching set as two pieces', () => {
  expect(listIn('white linen co-ord set, green short set').names).toEqual(['white linen shirt', 'white linen trousers', 'green shirt', 'green shorts']);
});

it('reads messy lists: no commas, short words, notes in brackets', async () => {
  const { listIn } = await import('./owned');
  expect(listIn('white tee blue jeans black boots').names).toEqual(['white tee', 'blue jeans', 'black boots']);
  expect(listIn('blk hoodie, nike af1s, black boots (a bit old), white hanes tees x3, grey sweater from grandma').names).toEqual(['black hoodie', 'nike af1s', 'black boots', 'white hanes tees', 'grey sweater']);
  for (const one of ['oxford blue shirt', 'jean jacket blue denim', 'black and white shirt', 'air force white sneakers', 'converse black high tops', 'polo white shirt', 'navy blue jeans']) expect(listIn(one).names, one).toHaveLength(1);
  expect(pieceFrom('black turtle neck', 'a')?.shape).toBe('knit');
});
