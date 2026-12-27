import { pieceFrom } from './owned';
import { expect, it } from 'vitest';
import type { Item, Season, Shape, Style } from '../types';
import { SHAPES } from '../types';
import { planTrip } from './pack';
import { STARTER } from './store';
import { DEFAULT_STYLES, styled } from './styles';

const closet = (list: [string, Shape, string][]) =>
  list.map(([name, shape, color], n) => styled({ id: `p${n}`, name, shape, color, category: SHAPES[shape].category, styles: [...DEFAULT_STYLES[shape]], seasons: ['spring', 'summer', 'fall', 'winter'], addedAt: n } as Item));
const plain = closet([['Black tee', 'tee', '#1b1b1b'], ['White tee', 'tee', '#f4f4f0'], ['Black hoodie', 'hoodie', '#1b1b1b'], ['Black jeans', 'jeans', '#1b1b1b'], ['Cargo pants', 'trousers', '#556b2f'], ['White sneakers', 'sneakers', '#f4f4f0']]);

it('plans every trip for every closet, with shoes on every day', () => {
  for (const wardrobe of [plain, STARTER.wardrobe])
    for (const season of ['winter', 'spring', 'summer', 'fall'] as Season[])
      for (const occasions of [['casual'], ['smart'], ['formal'], ['sporty', 'casual']] as Style[][]) {
        const plan = planTrip(wardrobe, { days: 4, occasions, season, light: true });
        expect(plan?.days, `${season} ${occasions}`).toHaveLength(4);
        for (const d of plan!.days) expect(d.items.some((i) => i.category === 'shoes')).toBe(true);
      }
});

it('leaves hoodies home in July and brings the warm coat in winter', () => {
  expect(planTrip(plain, { days: 4, occasions: ['casual'], season: 'summer', light: true })!.pieces.some((i) => i.shape === 'hoodie')).toBe(false);
  expect(planTrip(STARTER.wardrobe, { days: 5, occasions: ['casual'], season: 'winter', light: true })!.pieces.some((i) => i.shape === 'coat')).toBe(true);
});

it('packs for every occasion, a coat for winter and trunks for summer', () => {
  const own = 'white linen shirt, black tee, blue swim trunks, black jeans, white sneakers, black loafers, rain boots, wedding dress, navy coat, grey hoodie, beige chinos, wool sweater, white oxford shirt, blue shorts, silk tie, navy blazer, pajama pants, christmas sweater'.split(', ').flatMap((n, k) => pieceFrom(n, `k${k}`) ?? []);
  const bag = (season: 'summer' | 'winter', occasions: ('casual' | 'smart' | 'formal')[]) => planTrip(own, { days: 5, occasions, season, light: true })!.pieces.map((i) => i.name).join();
  expect(bag('summer', ['casual', 'smart'])).toMatch(/loafers/);
  expect(bag('summer', ['casual'])).toMatch(/swim trunks/);
  expect(bag('winter', ['formal'])).toMatch(/Navy coat/);
  for (const s of ['summer', 'winter'] as const) expect(bag(s, ['casual', 'smart'])).not.toMatch(/Rain boots|Wedding|Pajama|Christmas/);
});
