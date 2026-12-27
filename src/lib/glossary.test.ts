import { expect, it } from 'vitest';
import { meaning } from './glossary';

it('explains clothing words and compares two of them', () => {
  expect(meaning("what's a henley?")).toMatch(/^A henley is a tee/);
  expect(meaning('What are oxfords')).toMatch(/^Oxfords are the dressiest/);
  expect(meaning('whats the difference between loafers and moccasins')).toMatch(/Loafers are .* Moccasins are /);
  expect(meaning('trench vs overcoat')).toMatch(/A trench is .* An overcoat is /);
  for (const q of ['what is my cardigan worth', 'loafers', 'what are loafers for work', 'boots or loafers', 'what should i wear']) expect(meaning(q), q).toBeUndefined();
});
