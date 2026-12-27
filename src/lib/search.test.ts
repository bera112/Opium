import { expect, it } from 'vitest';
import { CATALOG } from './data';
import { nearly, searchItems } from './search';
import { STARTER } from './store';

const names = (q: string) => searchItems(STARTER.wardrobe, q).map((i) => i.name);

it('finds a piece by any everyday word for it', () => {
  expect(names('pants')).toContain('Black tailored trousers');
  expect(names('tshirt')).toContain('Black tee');
  expect(names('black tshirt')).toEqual(['Black tee']);
  expect(names('sweater')).toContain('Grey crewneck sweater');
  expect(names('gray')).toContain('Grey crewneck sweater');
  expect(names('blue')).toContain('Denim jacket');
  expect(names('blue pants')).toEqual(['Indigo straight jeans']);
  expect(names('shoes').length).toBe(3);
});

it('forgives one wrong letter, but not a different word', () => {
  expect(names('swaeter')).toContain('Grey crewneck sweater');
  expect(names('jackt')).toContain('Denim jacket');
  expect(names('ring')).toEqual([]);
  expect(nearly('coat', 'goat')).toBe(true);
  expect(nearly('coat', 'belt')).toBe(false);
});

it('puts names first', () => {
  expect(searchItems(CATALOG, 'denim')[0].name).toMatch(/denim/i);
});
