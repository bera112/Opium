import { describe, expect, it } from 'vitest';
import { fill, fingerprint, incomplete, slim } from './photobox';
import { STARTER, type State } from './store';

const photo = (n: number) => `data:image/webp;base64,${String(n).repeat(3000)}`;
const mine: State = { ...STARTER, wardrobe: STARTER.wardrobe.slice(0, 3).map((i, n) => ({ ...i, image: photo(n) })), body: { ...STARTER.body, photo: photo(9) } };

describe('photos kept in the database', () => {
  it('stay with the closet until they are stored', () => {
    const { light, missing } = slim(mine, new Map());
    expect(light).toEqual(mine);
    expect(missing.size).toBe(4);
  });
  it('leave only a pointer afterwards, and come back unchanged', () => {
    const { missing } = slim(mine, new Map());
    const { light, missing: none } = slim(mine, missing);
    expect(none.size).toBe(0);
    expect(JSON.stringify(light)).not.toContain('data:image');
    expect(fill(JSON.parse(JSON.stringify(light)), missing)).toEqual(mine);
  });
  it('keep the pointer when a photo cannot be read, and say so', () => {
    const { missing } = slim(mine, new Map());
    const { light } = slim(mine, missing);
    const back = fill(light, new Map());
    expect(back).toEqual(light);
    expect(incomplete(back)).toBe(true);
    expect(slim(back, new Map()).light).toEqual(light);
    expect(incomplete(mine)).toBe(false);
  });
  it('leave store pictures and older closets alone', () => {
    expect(slim(STARTER, new Map()).light).toEqual(STARTER);
    expect(fill(mine, new Map())).toEqual(mine);
  });
  it('have their own fingerprints', () => {
    expect(new Set(Array.from({ length: 500 }, (_, n) => fingerprint(photo(n)))).size).toBe(500);
  });
});
