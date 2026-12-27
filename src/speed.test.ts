import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('has no style rule that makes phones re-check the whole page on every tap', () => {
  // `:has(+ x)` once made switching tabs take ten times as long. Give the element a class instead.
  for (const f of readdirSync('src').filter((n) => n.endsWith('.css'))) expect([f, readFileSync(`src/${f}`, 'utf8').match(/:has\(\s*[+~][^)]*\)/g)]).toEqual([f, null]);
});
