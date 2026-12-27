import type { Item, Shape, Style } from '../types';

/** What a piece is usually worn for, going by its type alone. */
export const DEFAULT_STYLES: Record<Shape, Style[]> = {
  tee: ['casual'], shirt: ['smart', 'casual'], blouse: ['smart', 'casual'], knit: ['casual', 'smart'], cardigan: ['casual', 'smart'], hoodie: ['casual', 'street'],
  jacket: ['casual'], blazer: ['smart', 'formal'], coat: ['smart', 'casual'],
  jeans: ['casual', 'street'], trousers: ['smart', 'casual'], shorts: ['casual'], skirt: ['casual', 'smart'],
  dress: ['casual', 'smart'], jumpsuit: ['casual', 'smart'], sneakers: ['casual', 'street'], boots: ['casual', 'smart'], dressShoes: ['smart', 'formal'],
  heels: ['smart', 'formal'], flats: ['casual', 'smart'], sandals: ['casual'],
  bag: ['casual', 'smart'], cap: ['casual', 'sporty'], beanie: ['casual', 'street'], scarf: ['casual', 'smart'], belt: ['casual', 'smart'],
};

const SPORTY = /\btrack ?(?:pants?|suit|top|jacket)|\bjoggers?\b|\bsweat ?pants?\b|\bleggings?\b|\bgym\b|\brunning\b|\brunners?\b|\btraining\b|\bathletic|\bsports?\b|\byoga\b|\bjersey (?:top|shorts)|\bbasketball\b|\bfootball\b|\bsoccer\b|\btennis\b|\bworkout\b|\bcycling\b|\bbike shorts\b|\bcompression\b/;
/** By type: the first name that fits decides. */
const BY_NAME: Partial<Record<Shape, [RegExp, Style[]][]>> = {
  tee: [[/\bpolo\b/, ['casual', 'smart']], [/\bgraphic\b|\bband\b|\bvintage\b/, ['casual', 'street']]],
  shirt: [
    [/\bdress shirt\b|\btux|\bsuit\b/, ['smart', 'formal']],
    [/\bflannel|\bhawaiian|\bdenim\b|\bcamp\b|\bwork ?shirt|\bplaid|\bcheck/, ['casual', 'street']],
    [/\bpolo\b|\blinen\b|\bshort[- ]sleeve/, ['smart', 'casual']],
    [/./, ['smart', 'casual', 'formal']],
  ],
  blouse: [[/\bsilk|\bsatin/, ['smart', 'formal']]],
  trousers: [
    [/\bcargo|\bparachute|\bbaggy/, ['casual', 'street']],
    [/\bchinos?\b|\bkhakis?\b|\bcord|\blinen/, ['smart', 'casual']],
    [/\bsuit|\bdress pants|\btailored|\bpleated|\bwool/, ['smart', 'formal']],
    [/./, ['smart', 'casual', 'formal']],
  ],
  jacket: [[/\bsuit\b/, ['smart', 'formal']], [/\bleather\b|\bbiker\b/, ['casual', 'street', 'smart']], [/\bbomber\b|\bdenim\b|\bvarsity\b/, ['casual', 'street']]],
  coat: [[/\bpuffer|\bparka|\braincoat/, ['casual']], [/\bwool|\bovercoat|\btrench|\bcashmere/, ['smart', 'casual', 'formal']]],
  skirt: [[/\bsatin|\bsilk|\bpencil|\bpleated/, ['smart', 'formal']], [/\bdenim|\bmini/, ['casual', 'street']]],
  dress: [[/\bgown|\bevening|\bcocktail|\bslip\b|\bsatin|\bsilk|\bformal/, ['smart', 'formal']], [/\bsun ?dress|\bbeach|\bt-?shirt dress/, ['casual']]],
  jumpsuit: [[/\bsatin|\bsilk|\bevening/, ['smart', 'formal']]],
  boots: [[/\bhiking|\brain|\bsnow|\bwork boots|\bcombat/, ['casual', 'street']]],
  bag: [[/\bclutch|\bevening/, ['smart', 'formal']], [/\bbackpack|\bduffel|\bcanvas/, ['casual', 'street']]],
  belt: [[/\bdress belt/, ['smart', 'formal']]],
};

/** What a piece is worn for, reading its name too: leggings are for moving, a dress shirt isn't. */
export function stylesFor(shape: Shape, name = ''): Style[] {
  const n = name.toLowerCase();
  if (SPORTY.test(n) && !['dress', 'blazer', 'heels', 'dressShoes', 'coat'].includes(shape)) return ['sporty', 'casual'];
  return BY_NAME[shape]?.find(([re]) => re.test(n))?.[1] ?? DEFAULT_STYLES[shape];
}

/** Improves a piece that still has its type's standard styles. Anything someone chose themselves stays. */
export function styled(i: Item): Item {
  // The samples and Shop pieces were styled by hand.
  if (/^(own|shop)-/.test(i.id)) return i;
  const usual = DEFAULT_STYLES[i.shape];
  if (!usual || i.styles.length !== usual.length || !usual.every((s) => i.styles.includes(s))) return i;
  const better = stylesFor(i.shape, i.name);
  return better === usual ? i : { ...i, styles: [...better] };
}
