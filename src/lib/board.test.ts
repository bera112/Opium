import { describe, expect, it } from 'vitest';
import type { Item } from '../types';
import { rowsOf } from '../components/Rails';
import { boardPlaces, wardrobeLayout, type Box } from './board';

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
  it('gives several extras their own spots, on a rail or a shelf that is there', () => {
    const tie = make('tie', 'accessory', 'tie');
    const watch = make('watch', 'accessory', 'watch');
    const coat = make('coat', 'outerwear', 'coat');
    const apart = (a: Box, b: Box) => a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y || b.y + b.h <= a.y;
    for (const look of [[tee, jeans, boots, tie, watch, cap], [dress, boots, tie, watch], [dress, coat, boots, bag, watch], [tee, jeans, watch, cap], [coat, tee, jeans, boots, tie, bag]]) {
      const { places, rails, shelves } = wardrobeLayout(look);
      const extras = look.filter((i) => i.category === 'accessory');
      for (const set of [places, boardPlaces(look)]) extras.forEach((a, n) => extras.slice(n + 1).forEach((b) => expect(apart(set[a.id], set[b.id]), `${a.id} ${b.id}`).toBe(true)));
      for (const i of extras) {
        const b = places[i.id];
        const held = ['cap', 'watch'].includes(i.id) ? shelves.includes(b.y + b.h) : rails.some((r) => r.y === b.y && (r.x ?? 0) <= b.x && (r.x ?? 0) + r.w >= b.x + b.w);
        expect(held, `${i.id} in ${look.map((x) => x.id)}`).toBe(true);
      }
    }
  });
});
