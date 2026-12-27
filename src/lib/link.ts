import { shapeIn } from './names';

/** Reading a piece from a store's link. */

export interface FromLink {
  url: string;
  store: string;
  /** Only when the address spells it out. */
  name?: string;
}

const SMALL = /^(?:[a-z]{2}[-_][a-z]{2}|us|uk|en|eu|gb|de|fr|en-us|en-gb|www|shop|store|products?|collections?|item|items|p|pd|dp|t|c|s|men|women|mens|womens|html|clothing|sale|new)$/i;

/** Reads a store's address: who sells it and, usually, what it is. */
export function readLink(text: string): FromLink | undefined {
  // Apps often share a sentence around the link: "Check out this coat https://…".
  const found = /(?:https?:\/\/|www\.)\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S+/i.exec(text)?.[0];
  if (!found) return undefined;
  const around = text.replace(found, ' ').replace(/^\s*(?:check (?:out|this out)|look at|i found|see)\b:?\s*(?:this|these|the)?\s*|\b(?:on|at|from) \w+\s*:?\s*$|[|:!–—-]+\s*$/gi, '').trim();
  let url: URL;
  try {
    url = new URL(/^http/i.test(found) ? found : `https://${found}`);
  } catch {
    return undefined;
  }
  const host = url.hostname.replace(/^(?:www\d?|shop|store|us|uk|m|en)\./, '').split('.');
  const base = host.length > 2 && /^(?:co|com)$/.test(host[host.length - 2]) ? host[host.length - 3] : host[Math.max(0, host.length - 2)];
  const store = base.length <= 3 ? base.toUpperCase() : base.charAt(0).toUpperCase() + base.slice(1);
  const words = (part: string) =>
    decodeURIComponent(part.replace(/%(?![0-9a-f]{2})/gi, ''))
      .replace(/\.(?:html?|php|aspx?)$/i, '')
      .split(/[-_+\s]+/)
      // Article numbers aren't part of the name.
      .filter((w) => /^[\p{L}']+$/u.test(w) || w === '501');
  let best: string[] = [];
  try {
    const parts = url.pathname.split('/').filter((x) => x && !SMALL.test(x)).map(words).filter((w) => w.length > 1);
    // Only a part that names a piece counts: "new arrivals" isn't what it's called.
    best = parts.filter((w) => shapeIn(w.join(' '))).sort((a, b) => b.length - a.length)[0] ?? [];
  } catch {
    // An address that can't be decoded still gives the store.
  }
  if (!best.length && shapeIn(around)) best = around.split(/\s+/);
  const name = best.filter((w, i) => !(i < 2 && /^(?:mens?|womens?|men's|women's)$/i.test(w))).slice(0, 7).join(' ').toLowerCase();
  return { url: url.href, store, name: name ? name.charAt(0).toUpperCase() + name.slice(1) : undefined };
}
