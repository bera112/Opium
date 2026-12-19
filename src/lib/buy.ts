import type { Item } from '../types';
import { API_BASE } from './ai';
import { IS_ARTIFACT } from './platform';

/**
 * Where a "Shop" button goes. Inside the app, links go through Hanger's /api/go, which turns
 * them into commission links (Skimlinks / Sovrn / Amazon Associates, set on the server).
 * Shared links, backups and the artifact keep the plain store URL.
 *
 * - A store find from the server carries a signed `buy` path: the product page, with commission.
 * - A piece you added yourself keeps the link you typed: it's yours, no commission.
 * - An idea without a store: a shopping search for it (Amazon with your tag, if one is set).
 */
let config: { server: boolean; affiliate: boolean; onClick?: (item: Item) => void } = { server: false, affiliate: false };

/** Set once by the app: whether the server is up, commission is on, and what to do on a click. */
export function configureShop(c: Partial<typeof config>) {
  config = { ...config, ...c };
}
export const commissionOn = () => config.affiliate;
export const shopClicked = (item: Item) => config.onClick?.(item);

export function shopLink(item: Item, server = config.server): { href: string; viaHanger: boolean } {
  if (!IS_ARTIFACT && server) {
    if (item.buy) return { href: `${API_BASE}${item.buy}`, viaHanger: true };
    if (!item.url) return { href: `${API_BASE}/api/go?q=${encodeURIComponent(searchWords(item))}`, viaHanger: true };
  }
  if (item.url) return { href: item.url, viaHanger: false };
  return { href: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(searchWords(item))}`, viaHanger: false };
}

export function searchLink(words: string, server = config.server): string {
  return !IS_ARTIFACT && server
    ? `${API_BASE}/api/go?q=${encodeURIComponent(words)}`
    : `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(words)}`;
}

function searchWords(item: Item) {
  return [item.brand, item.name].filter(Boolean).join(' ');
}
