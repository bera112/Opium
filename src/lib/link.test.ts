import { expect, it } from 'vitest';
import { readLink } from './link';
import { colorIn, notClothes, shapeIn } from './names';
import { colorName } from './colors';

it('knows what a piece is from its name', () => {
  const kinds: [string, string][] = [
    ['Navy wool coat', 'coat'], ['white t-shirt', 'tee'], ['Denim jacket', 'jacket'], ['jean jacket', 'jacket'], ['Black dress shoes', 'dressShoes'], ['blue dress shirt', 'shirt'],
    ['Oxford shirt', 'shirt'], ['Shirt dress', 'dress'], ['running shoes', 'sneakers'], ['Grey sweatpants', 'trousers'], ['501 jeans', 'jeans'], ['sweatshirt', 'hoodie'], ['tote bag', 'bag'],
  ];
  for (const [name, shape] of kinds) expect([name, shapeIn(name)]).toEqual([name, shape]);
  expect(shapeIn('my favorite')).toBeUndefined();
});

it('knows the color from the name', () => {
  for (const [name, color] of [['Navy wool coat', 'Navy'], ['light denim jeans', 'Light denim'], ['gray hoodie', 'Grey'], ['blue jeans', 'Denim'], ['blue shirt', 'Sky blue'], ['sky blue shirt', 'Sky blue']]) expect(colorName(colorIn(name)!)).toBe(color);
  expect(colorIn('wool coat')).toBeUndefined();
});

it('reads store links', () => {
  expect(readLink('https://www.everlane.com/products/mens-wool-overcoat-camel?variant=1')).toMatchObject({ store: 'Everlane', name: 'Wool overcoat camel' });
  expect(readLink('https://www2.hm.com/en_us/productpage.1234567001.html')).toMatchObject({ store: 'HM', name: undefined });
  expect(readLink('https://www.uniqlo.com/us/en/products/E422992-000')).toMatchObject({ store: 'Uniqlo', name: undefined });
  expect(readLink('https://www.next.co.uk/style/st123/linen-shirt')).toMatchObject({ store: 'Next', name: 'Linen shirt' });
  expect(readLink('Black tee')).toBeUndefined();
  expect(readLink('https://x.com/%E0%A4%A')).toBeDefined();
});

it('knows what people call their clothes', () => {
  for (const [name, shape] of Object.entries({ 'Nike Air Force 1': 'sneakers', 'white Converse': 'sneakers', "Levi's 501": 'jeans', 'Doc Martens': 'boots', 'navy peacoat': 'coat', sundress: 'dress', 'crop top': 'tee', 'sweater vest': 'knit', 'suit jacket': 'blazer', 'Converse hoodie': 'hoodie', abaya: 'dress', hijab: 'scarf', clutch: 'bag' })) expect([name, shapeIn(name)]).toEqual([name, shape]);
  expect(colorName(colorIn('wine red dress')!)).toBe('Burgundy');
  expect(colorName(colorIn('light blue jeans')!)).toBe('Light denim');
  expect(colorName(colorIn('off-white hoodie')!)).toBe('Cream');
  expect(notClothes('black socks')).toBe('socks');
  expect(notClothes('black tee')).toBeUndefined();
});

it('finds the link inside a shared message, and without https', () => {
  expect(readLink('Check out this wool coat https://www.zara.com/p01234.html')).toMatchObject({ store: 'Zara', name: 'Wool coat', url: 'https://www.zara.com/p01234.html' });
  expect(readLink('uniqlo.com/us/en/products/linen-shirt')).toMatchObject({ store: 'Uniqlo', name: 'Linen shirt' });
  expect(readLink('red wool scarf')).toBeUndefined();
});
