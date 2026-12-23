import { describe, expect, it } from 'vitest';
import { pack, parcelHere, takeIn, unpack } from './move';
import { STARTER } from './store';

const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const mine = JSON.stringify({ ...STARTER, welcomed: true });

describe('moving to the new address', () => {
  it('packs and unpacks a closet, accents included', async () => {
    const p = { state: JSON.stringify({ n: 'Bluza ş 👕'.repeat(20000) }), code: 'ABC' };
    expect(await unpack(await pack(p))).toEqual(p);
  });
  it('leaves the untouched sample closet behind', () => {
    expect(parcelHere(memory())).toBeUndefined();
    expect(parcelHere(memory({ 'opium.v1': JSON.stringify(STARTER) }))).toBeUndefined();
    expect(parcelHere(memory({ 'opium.v1': mine }))?.state).toBe(mine);
  });
  it('moves in with its backup code when nothing is here', async () => {
    const s = memory({ 'opium.v1': JSON.stringify(STARTER) });
    expect(await takeIn({ state: mine, code: 'CODE' }, s)).toBeUndefined();
    expect(JSON.parse(s.getItem('opium.v1')!).welcomed).toBe(true);
    expect(s.getItem('hanger-backup-code')).toBe('CODE');
  });
  it('never replaces a closet here without asking', async () => {
    const here = JSON.stringify({ ...STARTER, welcomed: true, wardrobe: STARTER.wardrobe.slice(0, 2) });
    const s = memory({ 'opium.v1': here });
    const w = await takeIn({ state: mine, code: 'CODE' }, s);
    expect(w?.state.wardrobe).toHaveLength(STARTER.wardrobe.length);
    expect(s.getItem('opium.v1')).toBe(here);
    expect(s.getItem('hanger-backup-code')).toBeNull();
    w!.taken();
    expect(await takeIn({ state: mine }, s)).toBeUndefined();
  });
});
