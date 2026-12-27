import { expect, it } from 'vitest';
import { localAnswer, type AssistantContext } from './assistant';
import { CATALOG } from './data';
import { pieceFrom } from './owned';

const own = 'camel coat, grey sweater, white tee, blue jeans, black trousers, brown boots, white sneakers'.split(', ').map((n, k) => pieceFrom(n, `e${k}`)!);
const by = new Map([...CATALOG, ...own].map((i) => [i.id, i]));
const ctx = { wardrobe: own, shop: CATALOG, wishlist: [], saved: [], signals: [], plans: {}, wearLog: [], lookup: (id: string) => by.get(id), canSearch: false } as unknown as AssistantContext;

it.each([
  ['how do i wash my hoodie', /inside out/i],
  ['how do i wash my wool coat', /dry clean/i],
  ['how do i clean my tote', /damp cloth/],
  ['can i put my shirt in the dryer', /Low heat/],
  ['i gained weight what do i wear', /Wear your size today/],
  ['where should my pants end', /ankle bone/],
  ['can i wear stripes with checks', /one is big/],
  ['can you see my photos', /Tap the camera/],
  ['do you work offline', /without internet/],
  ['do you sell my data', /no tracking/],
  ['organize my closet', /groups pieces by type/],
])('knows about "%s"', (q, answer) => {
  expect(localAnswer(q, ctx).content).toMatch(answer);
});

it('does not mistake getting dressed for laundry', () => {
  for (const q of ['what should i wear to clean the house', 'clean look for work', 'outfit for a flight with no wifi']) expect(localAnswer(q, ctx).outfits?.length, q).toBeGreaterThan(0);
});

it('hangs one of a kind', () => {
  expect(['white tees', 'black dresses', 'blue jeans', 'wool scarves', 'white sneakers', 'black dress'].map((n) => pieceFrom(n, 'x')?.name)).toEqual(['White tee', 'Black dress', 'Blue jeans', 'Wool scarf', 'White sneakers', 'Black dress']);
});
