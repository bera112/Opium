export type Print = 'stripes' | 'pinstripes' | 'checks' | 'dots' | 'flowers' | 'quilt' | 'spots';

/** What a drawn piece should show, from the words people use for it. */
export function printOf(name: string): Print | undefined {
  const n = name.toLowerCase();
  if (/\bpin ?strip/.test(n)) return 'pinstripes';
  if (/\bstrip(?:e|es|ed|ey|y)\b|\bbreton\b/.test(n)) return 'stripes';
  if (/\b(?:check(?:s|ed|ered)?|plaid|tartan|gingham|flannel|madras)\b/.test(n)) return 'checks';
  if (/\b(?:polka|dots?|dotted|spotted)\b/.test(n)) return 'dots';
  if (/\b(?:floral|flowers?|flowery|botanical)\b/.test(n)) return 'flowers';
  if (/\b(?:leopard|cheetah|animal print)\b/.test(n)) return 'spots';
  if (/\b(?:puffer|puffy|quilted|padded|down (?:coat|jacket|vest))\b/.test(n)) return 'quilt';
  return undefined;
}

/** Loud enough that a second one competes with it, and what to call it. */
const LOUD: Partial<Record<Print, string>> = { stripes: 'stripes', checks: 'checks', dots: 'dots', flowers: 'flowers', spots: 'leopard spots' };
export const loudPrint = (name: string) => LOUD[printOf(name) ?? 'quilt'];
