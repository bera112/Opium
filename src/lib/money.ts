import type { Item } from '../types';

const cache = new Map<string, Intl.NumberFormat>();

export function money(amount: number, currency = 'USD'): string {
  const key = `${currency}:${amount % 1 ? 2 : 0}`;
  let f = cache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: amount % 1 ? 2 : 0 });
    } catch {
      f = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    }
    cache.set(key, f);
  }
  return f.format(amount);
}

/** Formatted price of an item, in its own currency. */
export const price = (i: Item) => (i.price != null ? money(i.price, i.currency) : '');

/** Sum of prices; mixed currencies are shown side by side. */
export function total(items: Item[]): string {
  const by = new Map<string, number>();
  for (const i of items) if (i.price != null) by.set(i.currency ?? 'USD', (by.get(i.currency ?? 'USD') ?? 0) + i.price);
  return [...by.entries()].map(([c, n]) => money(n, c)).join(' + ');
}
