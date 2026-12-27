import { expect, it } from 'vitest';
import { firstDayOfWeek } from './week';

it('starts the week the way each country does', () => {
  expect(firstDayOfWeek('en-US')).toBe(0);
  expect(firstDayOfWeek('en')).toBe(0);
  expect(firstDayOfWeek('en-GB')).toBe(1);
  expect(firstDayOfWeek('tr-TR')).toBe(1);
  expect(firstDayOfWeek('nonsense!!')).toBe(1);
});
