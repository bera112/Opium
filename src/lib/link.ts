import type { Shape } from '../types';
import { PALETTE } from './colors';
import { familyOf } from './words';

/** Reading what a piece is from its name ("navy wool coat") or from a store's link. */

/** What each kind is called in names. The last word usually says what it is, so the latest match wins. */
const CALLED: [RegExp, Shape][] = [
  [/\bt-?shirts?\b|\btees?\b|\btank\b|\bcamisole\b/g, 'tee'],
  [/(?<!t-)(?<!t)\bshirts?\b|\bpolos?\b|\boxfords?\b(?! shoes)|\bflannel\b|\bbutton[- ]?(?:down|up)\b/g, 'shirt'],
  [/\bblouses?\b/g, 'blouse'],
  [/\bsweaters?\b|\bjumpers?\b|\bpullovers?\b|\bcrewnecks?\b|\bturtlenecks?\b|\bknits?\b/g, 'knit'],
  [/\bcardigans?\b/g, 'cardigan'],
  [/\bhoodies?\b|\bsweatshirts?\b/g, 'hoodie'],
  [/\bjackets?\b|\bbombers?\b|\bpuffers?\b|\bparkas?\b|\bovershirts?\b|\bwindbreakers?\b|\bvests?\b/g, 'jacket'],
  [/\bblazers?\b/g, 'blazer'],
  [/\bcoats?\b|\btrench\b|\bovercoats?\b/g, 'coat'],
  [/\bjeans?\b(?! jacket)/g, 'jeans'],
  [/\btrousers?\b|\bpants?\b|\bchinos?\b|\bslacks\b|\bjoggers?\b|\bleggings?\b|\bsweatpants\b|\bcargos?\b/g, 'trousers'],
  [/\bshorts\b/g, 'shorts'],
  [/\bskirts?\b/g, 'skirt'],
  [/\bdress(?:es)?\b(?! (?:shoes?|shirts?|pants?))|\bgowns?\b/g, 'dress'],
  [/\bjumpsuits?\b|\brompers?\b|\boveralls?\b/g, 'jumpsuit'],
  [/\bsneakers?\b|\btrainers?\b|\brunners?\b|\brunning shoes?\b/g, 'sneakers'],
  [/\bboots?\b/g, 'boots'],
  [/\bloafers?\b|\bdress shoes?\b|\boxford shoes?\b|\bbrogues?\b|\bderb(?:y|ies)\b/g, 'dressShoes'],
  [/\bheels?\b|\bpumps?\b|\bstilettos?\b/g, 'heels'],
  [/\bflats\b|\bballerinas?\b/g, 'flats'],
  [/\bsandals?\b|\bslides\b|\bflip[- ]flops?\b/g, 'sandals'],
  [/\bbags?\b|\btotes?\b|\bbackpacks?\b|\bpurses?\b/g, 'bag'],
  [/\bcaps?\b|\bhats?\b/g, 'cap'],
  [/\bbeanies?\b/g, 'beanie'],
  [/\bscar(?:f|ves)\b/g, 'scarf'],
  [/\bbelts?\b/g, 'belt'],
];

export function shapeIn(name: string): Shape | undefined {
  const text = name.toLowerCase();
  let best: { at: number; shape: Shape } | undefined;
  for (const [re, shape] of CALLED) for (const m of text.matchAll(re)) if (!best || m.index + m[0].length > best.at) best = { at: m.index + m[0].length, shape };
  return best?.shape;
}

const COLORS = PALETTE.map((p) => p.name.toLowerCase()).sort((a, b) => b.length - a.length);

/** The hex of the first color named, if any. */
export function colorIn(name: string): string | undefined {
  const text = name.toLowerCase().replace(/\bgray\b/g, 'grey');
  const hits = [...COLORS, 'blue', 'green', 'purple', 'yellow', 'orange'].flatMap((c) => {
    const at = text.search(new RegExp(`\\b${c}\\b`));
    return at < 0 ? [] : [{ at, c }];
  });
  // "Light denim" and "sky blue" win over the plain word inside them.
  const first = hits.sort((a, b) => a.at - b.at || b.c.length - a.c.length)[0];
  if (!first) return undefined;
  // A plain "blue" is a different blue on jeans than on a shirt.
  if (first.c === 'blue') {
    const kind = shapeIn(text);
    const usual = kind === 'jeans' || /\bdenim\b/.test(text) ? 'Denim' : kind === 'shirt' || kind === 'blouse' ? 'Sky blue' : kind === 'tee' || kind === 'dress' ? 'Cobalt' : 'Navy';
    return PALETTE.find((p) => p.name === usual)!.hex;
  }
  const palette = COLORS.includes(first.c) ? first.c : first.c === 'green' ? 'forest' : familyOf(first.c)?.[0].toLowerCase();
  return PALETTE.find((p) => p.name.toLowerCase() === palette)?.hex;
}

export interface FromLink {
  url: string;
  store: string;
  /** Only when the address spells it out. */
  name?: string;
}

const SMALL = /^(?:[a-z]{2}[-_][a-z]{2}|us|uk|en|eu|gb|de|fr|en-us|en-gb|www|shop|store|products?|collections?|item|items|p|pd|dp|t|c|s|men|women|mens|womens|html|clothing|sale|new)$/i;

/** Reads a store's address: who sells it and, usually, what it is. */
export function readLink(text: string): FromLink | undefined {
  const found = /^\s*((?:https?:\/\/|www\.)\S+)\s*$/i.exec(text)?.[1];
  if (!found) return undefined;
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
  const name = best.filter((w, i) => !(i < 2 && /^(?:mens?|womens?|men's|women's)$/i.test(w))).slice(0, 7).join(' ').toLowerCase();
  return { url: url.href, store, name: name ? name.charAt(0).toUpperCase() + name.slice(1) : undefined };
}
