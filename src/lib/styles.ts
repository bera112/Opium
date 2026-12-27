import { SEASONS, type Item, type Season, type Shape, type Style } from '../types';

/** What a piece is usually worn for, going by its type alone. */
export const DEFAULT_STYLES: Record<Shape, Style[]> = {
  tee: ['casual'], shirt: ['smart', 'casual'], blouse: ['smart', 'casual'], knit: ['casual', 'smart'], cardigan: ['casual', 'smart'], hoodie: ['casual', 'street'],
  jacket: ['casual'], blazer: ['smart', 'formal'], coat: ['smart', 'casual'],
  jeans: ['casual', 'street'], trousers: ['smart', 'casual'], shorts: ['casual'], skirt: ['casual', 'smart'],
  dress: ['casual', 'smart'], jumpsuit: ['casual', 'smart'], sneakers: ['casual', 'street'], boots: ['casual', 'smart'], dressShoes: ['smart', 'formal'],
  heels: ['smart', 'formal'], flats: ['casual', 'smart'], sandals: ['casual'],
  bag: ['casual', 'smart'], cap: ['casual', 'sporty'], beanie: ['casual', 'street'], scarf: ['casual', 'smart'], belt: ['casual', 'smart'],
  tie: ['smart', 'formal'], sunglasses: ['casual', 'smart', 'street', 'sporty'], watch: ['casual', 'smart', 'formal'], jewelry: ['casual', 'smart', 'formal'], gloves: ['casual', 'smart'],
};

/** Worn every day, whatever the weather or the occasion: never a winter extra. */
export const worn = (i: { name: string; category?: string }) => (!i.category || i.category === 'accessory') && /\bhijab|\bkhimar|\bniqab|\bhead ?scar|\bturban/i.test(i.name);

/** Pieces made for one thing. They wait for it: nobody wears a wedding dress to the office or rain boots to dinner. */
export type Purpose = 'bride' | 'wet' | 'sun' | 'swim' | 'ski' | 'gym' | 'xmas' | 'bed' | 'party';
const PURPOSE: [RegExp, Purpose][] = [
  [/\bwedding (?:dress|gown)\b|\bbridal\b/i, 'bride'],
  [/\b(?:christmas|xmas|ugly|santa|reindeer|halloween)\b/i, 'xmas'],
  [/\bpajamas?\b|\bpyjamas?\b|\bpjs?\b|\bslippers?\b|\bnight ?(?:gown|shirt|dress)\b|\b(?:bath)?robe\b|\bsleep\b/i, 'bed'],
  [/\bsequin|\bglitter|\brhinestone|\bsparkl/i, 'party'],
  [/\brain ?boots?\b|\bwellies\b|\bwellingtons?\b|\bwaders\b/i, 'wet'],
  [/\bstraw\b|\bsun ?hat\b|\bpanama hat\b/i, 'sun'],
  [/\bswim(?:ming)?\b|\bswim(?:wear|suit)\b|\bboard ?shorts\b|\btrunks\b|\brash ?guard\b|\bcover[- ]?up\b/i, 'swim'],
  [/\bski\b|\bsnowboard(?:ing)?\b|\bsnow ?(?:pants|suit|boots)\b/i, 'ski'],
  [/\b(?:gym|running|basketball|training|compression|cycling|bike|biker|workout|athletic) (?:shorts|leggings|tights|tank|top)\b|\bsports bra\b|\bcleats\b/i, 'gym'],
];
export const purposeOf = (i: { name: string }): Purpose | undefined => PURPOSE.find(([re]) => re.test(i.name))?.[1];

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
  if ((shape === 'scarf' || shape === 'beanie') && worn({ name })) return ['casual', 'smart', 'formal', 'street', 'sporty'];
  if (SPORTY.test(n) && !['dress', 'blazer', 'heels', 'dressShoes', 'coat'].includes(shape)) return ['sporty', 'casual'];
  return BY_NAME[shape]?.find(([re]) => re.test(n))?.[1] ?? DEFAULT_STYLES[shape];
}

/** When a piece is usually worn, going by its name first and then its type. */
export function seasonsFor(shape: Shape, name = ''): Season[] {
  const n = name.toLowerCase();
  if (worn({ name })) return [...SEASONS];
  if (/\b(?:puffer|parka|down|fur|shearling|fleece|sherpa|ski|snow|thermal|cable|chunky|wool|cashmere|tweed|velvet|corduroys?|flannel|turtle ?neck|uggs?)\b/.test(n) && !/\bmerino tee|\bfaux fur trim/.test(n)) return ['fall', 'winter'];
  if (/\b(?:linen|sun ?dress|straw|raffia|sandals|flip ?flops|espadrilles?|swim\w*|trunks|tank|tube|halter|seersucker|hawaiian)\b/.test(n)) return ['spring', 'summer'];
  if (/\b(?:trench|rain ?coat|windbreaker|anorak)\b/.test(n)) return ['spring', 'fall', 'winter'];
  if (/\b(?:crop(?:ped)? (?:top|tee|tank)|bralette|bustier)\b/.test(n)) return ['spring', 'summer', 'fall'];
  if (shape === 'boots' && !/\b(?:cowboy|western|ankle|booties?)\b/.test(n)) return ['spring', 'fall', 'winter'];
  if ((shape === 'knit' || shape === 'hoodie') && !/\b(?:cotton|light(?:weight)?|thin|silk|sleeveless|vest|summer)\b/.test(n)) return ['spring', 'fall', 'winter'];
  if (['coat', 'scarf', 'gloves', 'beanie'].includes(shape)) return /\bsilk\b/.test(n) ? [...SEASONS] : ['fall', 'winter'];
  if (shape === 'shorts' || shape === 'sandals') return ['spring', 'summer'];
  return [...SEASONS];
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

/** Never the dressy choice, whatever its type says. */
export const offDuty = (i: Item) => /cargo|ripped|distressed|track ?pants|sweatpants|jogger/i.test(i.name);

/** How far a piece is from dressed up, for closets without a complete smart outfit: a shirt with jeans beats a hoodie. */
const TOO_CASUAL: Partial<Record<Shape, number>> = { hoodie: 0.25, shorts: 0.3, tee: 0.14, jeans: 0.09, sneakers: 0.09, sandals: 0.12, cap: 0.2, beanie: 0.12, jacket: 0.05 };
export const tooCasual = (i: Item) => (offDuty(i) ? 0.2 : 0) + (i.styles.includes('sporty') && !i.styles.includes('smart') ? 0.25 : 0) + (TOO_CASUAL[i.shape] ?? (i.styles.some((s) => s === 'smart' || s === 'formal') ? 0 : 0.12));
/** The same for exercise: what you could still move in. */
const tooStiff = (i: Item) => (i.styles.includes('sporty') || ['tee', 'shorts', 'sneakers'].includes(i.shape) ? 0 : i.shape === 'hoodie' ? 0.04 : i.shape === 'jeans' ? 0.1 : 0.2);

/**
 * What to choose from for an occasion. Pieces that suit it, and where someone owns none of a kind
 * (no smart shoes, say) the nearest thing to it, so there is always something to wear.
 */
export function rightFor(all: Item[], occasion: Style | 'any'): Item[] {
  if (occasion === 'any') return all;
  const cost = occasion === 'sporty' ? tooStiff : occasion === 'smart' || occasion === 'formal' ? tooCasual : () => 0;
  const right = all.filter((i) => i.styles.includes(occasion) || (occasion === 'formal' && i.category === 'dress' && i.styles.includes('smart')));
  const have = (c: Item['category']) => right.some((i) => i.category === c);
  const nearest = (c: Item['category']) => {
    const those = all.filter((i) => i.category === c);
    const low = Math.min(...those.map(cost));
    return those.filter((i) => cost(i) <= low + 0.05);
  };
  const more: Item[] = [];
  if (!have('shoes')) more.push(...nearest('shoes'));
  if (!have('dress')) {
    if (!have('top')) more.push(...nearest('top'));
    if (!have('bottom')) more.push(...nearest('bottom'));
    if (!all.some((i) => i.category === 'top') || !all.some((i) => i.category === 'bottom')) more.push(...nearest('dress'));
  }
  return [...right, ...more];
}
