import { expect, it } from 'vitest';
import type { Item, Shape } from '../types';
import { craft } from './craft';
import { printOf } from './prints';

const piece = (name: string, shape: Shape, category: Item['category'], color = '#f4f4f0'): Item => ({ id: name, name, shape, category, color, styles: ['casual'], seasons: [], addedAt: 0 });

it('reads a print from the name and nothing else', () => {
  const said: Record<string, string | undefined> = { 'Floral midi dress': 'flowers', 'Breton striped tee': 'stripes', 'Red flannel': 'checks', 'Polka dot skirt': 'dots', 'Pinstripe trousers': 'pinstripes', 'Leopard flats': 'spots', 'Black puffer': 'quilt', 'White tee': undefined, 'Down to earth hoodie': undefined, 'Light-wash jeans': undefined };
  for (const [name, print] of Object.entries(said)) expect(printOf(name), name).toBe(print);
});

it('lets one print stand out and keeps two apart', () => {
  const jeans = piece('Blue jeans', 'jeans', 'bottom', '#5878a0');
  const plain = craft([piece('White tee', 'tee', 'top'), jeans]);
  const one = craft([piece('Striped tee', 'tee', 'top'), jeans]);
  const two = craft([piece('Striped tee', 'tee', 'top'), piece('Floral skirt', 'skirt', 'bottom')]);
  expect(one.good).toBe('One print: stripes');
  expect(one.delta).toBe(plain.delta);
  expect(two.delta).toBeLessThan(plain.delta - 0.05);
});

it('draws a kind the way its name says', async () => {
  const { drawingOf } = await import('../components/variants');
  const { DRAWINGS } = await import('../components/drawings');
  expect(drawingOf('tee', 'White tee')).toBe(DRAWINGS.tee);
  expect(drawingOf('jacket', 'Denim jacket')).toBe(DRAWINGS.jacket);
  for (const [shape, name] of [['tee', 'Tank top'], ['shirt', 'Navy polo'], ['knit', 'Turtleneck'], ['trousers', 'Black leggings'], ['dress', 'Slip dress'], ['boots', 'Knee-high boots'], ['bag', 'Backpack'], ['cap', 'Straw hat']] as [Shape, string][]) expect(drawingOf(shape, name), name).not.toBe(DRAWINGS[shape]);
});
