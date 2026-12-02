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

/**
 * Rough exchange rates from US dollars, only for *typical* shop prices (ideas, not listings),
 * which are always shown with "~". Prices you type are kept in your own currency.
 */
const PER_USD: Record<string, number> = {
  USD: 1, EUR: 0.92, GBP: 0.79, TRY: 41, CAD: 1.37, AUD: 1.52, NZD: 1.65, JPY: 150, CNY: 7.2, INR: 85, KRW: 1380,
  MXN: 18.5, BRL: 5.4, CHF: 0.88, SEK: 10.5, NOK: 10.8, DKK: 6.9, PLN: 3.9, AED: 3.67, SAR: 3.75, ZAR: 18, SGD: 1.34, HKD: 7.8,
};
export const CURRENCIES = Object.keys(PER_USD);

/** The phone's local currency (e.g. TRY for tr-TR), falling back to USD. */
export function localCurrency(): string {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region ?? '';
    const map: Record<string, string> = {
      US: 'USD', TR: 'TRY', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CN: 'CNY', IN: 'INR', KR: 'KRW', MX: 'MXN', BR: 'BRL',
      CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', AE: 'AED', SA: 'SAR', ZA: 'ZAR', SG: 'SGD', HK: 'HKD',
    };
    const euro = ['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'PT', 'IE', 'FI', 'GR', 'LU', 'SK', 'SI', 'EE', 'LV', 'LT', 'CY', 'MT', 'HR'];
    return map[region] ?? (euro.includes(region) ? 'EUR' : 'USD');
  } catch {
    return 'USD';
  }
}

let display = 'USD';
/** Set the currency typical prices are shown in. */
export function setDisplayCurrency(c: string) {
  display = PER_USD[c] ? c : 'USD';
}
export const displayCurrency = () => display;

/** A typical (catalog) price converted to your currency and rounded to a natural number. */
function typical(usd: number): { amount: number; currency: string } {
  const rate = PER_USD[display] ?? 1;
  const raw = usd * rate;
  const step = raw >= 10000 ? 500 : raw >= 1000 ? 50 : raw >= 100 ? 5 : 1;
  return { amount: Math.round(raw / step) * step, currency: display };
}

const isTypical = (i: Item) => i.id.startsWith('shop-');

/** Formatted price of an item: your own items in their currency, typical shop prices in yours. */
export const price = (i: Item) => {
  if (i.price == null) return '';
  if (isTypical(i)) {
    const t = typical(i.price);
    return money(t.amount, t.currency);
  }
  return money(i.price, i.currency);
};

/** Price as a number in the display currency (for value comparisons). */
export const priceValue = (i: Item) => (i.price == null ? undefined : isTypical(i) ? typical(i.price).amount : i.price);

/** Sum of prices; mixed currencies are shown side by side. */
export function total(items: Item[]): string {
  const by = new Map<string, number>();
  for (const i of items) {
    if (i.price == null) continue;
    const c = isTypical(i) ? display : (i.currency ?? 'USD');
    by.set(c, (by.get(c) ?? 0) + priceValue(i)!);
  }
  return [...by.entries()].map(([c, n]) => money(n, c)).join(' + ');
}
