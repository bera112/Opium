import { describe, expect, it } from 'vitest';
import type { Item } from '../types';
import { rowsOf } from '../components/Rails';
import { wardrobeLayout } from './board';

const make = (id: string, category: Item['category'], shape: Item['shape']) => ({ id, category, shape }) as Item;
const tee = make('tee', 'top', 'tee');
const jeans = make('jeans', 'bottom', 'jeans');
const boots = make('boots', 'shoes', 'boots');
const cap = make('cap', 'accessory', 'cap');
const bag = make('bag', 'accessory', 'bag');
const dress = make('dress', 'dress', 'dress');

describe('wardrobe', () => {
  it('never mixes a rail and a shelf in one row, loses nothing, and puts half-empty rows last', () => {
    const rows = rowsOf([tee, boots, jeans, cap, bag], 2).map((r) => r.map((i) => i.id));
    expect(rows).toEqual([['tee', 'jeans'], ['boots', 'cap'], ['bag']]);
  });
  it('stands shoes and hats on shelves and hangs bags', () => {
    expect(wardrobeLayout([tee, jeans, boots, cap]).shelves).toHaveLength(2);
    expect(wardrobeLayout([tee, jeans, boots, bag]).shelves).toHaveLength(1);
  });
  it('gives every hanging piece a rail that reaches it', () => {
    for (const look of [[tee, jeans, boots, bag], [dress, boots, bag], [tee, bag], [tee, jeans], [dress]]) {
      const { boxes, rails } = wardrobeLayout(look);
      for (const i of look.filter((x) => x.category !== 'shoes')) {
        const b = boxes[i.category]!;
        expect(rails.some((r) => r.y === b.y && r.w >= b.x + b.w)).toBe(true);
      }
    }
  });
});
