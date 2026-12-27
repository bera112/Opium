import { tasteIn, type Taste } from './looks';
import type { Item, Season } from '../types';
import { colorName, isNeutral, PALETTE } from './colors';
import { shapeIn } from './names';
import { SHAPES } from '../types';

/** Reading everyday sentences about clothes: which pieces, which colors, what weather. */

export interface Meant {
  /** The word they used. */
  word: string;
  hit: (i: Item) => boolean;
}

/** Everyday words for clothes. The first match wins, so the specific ones come first. */
export const WORDS: [RegExp, string, (i: Item) => boolean][] = [
  [/\bt-?shirts?\b|\btees?\b/, 'tee', (i) => i.shape === 'tee'],
  [/\bdress shoes?\b|\bloafers?\b|\boxford shoes?\b/, 'loafers', (i) => i.shape === 'dressShoes'],
  [/\bsneakers?\b|\btrainers?\b/, 'sneakers', (i) => i.shape === 'sneakers'],
  [/\bboots?\b/, 'boots', (i) => i.shape === 'boots'],
  [/\bheels?\b/, 'heels', (i) => i.shape === 'heels'],
  [/\bflats\b/, 'flats', (i) => i.shape === 'flats'],
  [/\bsandals?\b/, 'sandals', (i) => i.shape === 'sandals'],
  [/\bshoes?\b|\bfootwear\b/, 'shoes', (i) => i.category === 'shoes'],
  [/\bjeans?\b/, 'jeans', (i) => i.shape === 'jeans'],
  [/\bshorts\b/, 'shorts', (i) => i.shape === 'shorts'],
  [/\bskirts?\b/, 'skirt', (i) => i.shape === 'skirt'],
  [/\bchinos?\b/, 'chinos', (i) => /chino/i.test(i.name)],
  [/\bleggings?\b/, 'leggings', (i) => /legging/i.test(i.name)],
  [/\bjoggers?\b|\bsweat ?pants\b/, 'joggers', (i) => /jogger|sweat ?pant|track pant/i.test(i.name)],
  [/\btrousers?\b|\bslacks\b/, 'trousers', (i) => i.shape === 'trousers'],
  [/\bpants\b/, 'pants', (i) => i.shape === 'trousers' || i.shape === 'jeans'],
  [/\bbottoms?\b/, 'bottoms', (i) => i.category === 'bottom'],
  [/\bcoats?\b/, 'coat', (i) => i.shape === 'coat'],
  [/\bblazers?\b/, 'blazer', (i) => i.shape === 'blazer'],
  [/\bjackets?\b/, 'jacket', (i) => i.shape === 'jacket' || i.shape === 'blazer'],
  [/\bouterwear\b|\blayers?\b/, 'layer', (i) => i.category === 'outerwear'],
  [/\bhoodies?\b/, 'hoodie', (i) => i.shape === 'hoodie'],
  [/\bcardigans?\b/, 'cardigan', (i) => i.shape === 'cardigan'],
  [/\bsweaters?\b|\bjumpers?\b|\bknits?\b/, 'sweater', (i) => i.shape === 'knit'],
  [/\bblouses?\b/, 'blouse', (i) => i.shape === 'blouse'],
  [/\bshirts?\b/, 'shirt', (i) => i.shape === 'shirt'],
  [/\btops?\b/, 'top', (i) => i.category === 'top'],
  [/\bjumpsuits?\b/, 'jumpsuit', (i) => i.shape === 'jumpsuit'],
  [/\bdress(es)?\b/, 'dress', (i) => i.shape === 'dress'],
  [/\bbeanies?\b/, 'beanie', (i) => i.shape === 'beanie'],
  [/\bcaps?\b/, 'cap', (i) => i.shape === 'cap'],
  [/\bhats?\b/, 'hat', (i) => i.shape === 'beanie' || i.shape === 'cap'],
  [/\bscarf|\bscarves/, 'scarf', (i) => i.shape === 'scarf'],
  [/\bbelts?\b/, 'belt', (i) => i.shape === 'belt'],
  [/\b(?:bow ?|neck ?)?ties?\b(?![- ]?dye)(?! (?:up|a|the|my|your|it|in|back|together)\b)/, 'tie', (i) => i.shape === 'tie'],
  [/\bsun ?glasses\b|\bshades\b/, 'sunglasses', (i) => i.shape === 'sunglasses'],
  [/\b(?:my|a|the|which|what|wrist) watch(?:es)?\b|^watch$/, 'watch', (i) => i.shape === 'watch'],
  [/\bjewel(?:le)?ry\b|\bnecklaces?\b|\bbracelets?\b|\bear ?rings?\b/, 'jewelry', (i) => i.shape === 'jewelry'],
  [/\bgloves?\b|\bmittens\b/, 'gloves', (i) => i.shape === 'gloves'],
  [/\bbags?\b|\btote\b|\bpurse\b/, 'bag', (i) => i.shape === 'bag'],
  [/\baccessor/, 'accessory', (i) => i.category === 'accessory'],
];

const PLAIN = new Set([...PALETTE.flatMap((p) => p.name.toLowerCase().split(' ')), 'blue', 'light', 'dark', 'with', 'from', 'this', 'that', 'what', 'some', 'today', 'tonight', 'look', 'outfit', 'dress', 'nice', 'good', 'best', 'pair', 'long', 'short']);
const bare = (w: string) => w.replace(/'s$|s$/, '');

/** "My converse", "the leather jacket": a word from a piece's own name says which one, if it isn't just its kind or color. */
function byItsName(phrase: string, closet: Item[]): Meant | undefined {
  const kind = WORDS.find(([re]) => re.test(phrase));
  const pool = kind ? closet.filter(kind[2]) : closet;
  const telling = phrase.toLowerCase().split(/[^a-z0-9']+/).filter((w) => w.length > 3 && !PLAIN.has(w) && !WORDS.some(([re]) => re.test(w))).map(bare);
  const has = (i: Item, w: string) => i.name.toLowerCase().split(/[^a-z0-9']+/).some((x) => bare(x) === w);
  const used = telling.filter((w) => pool.some((i) => has(i, w)));
  const hits = used.length ? pool.filter((i) => used.every((w) => has(i, w))) : [];
  if (!hits.length || hits.length === pool.length) return undefined;
  const ids = new Set(hits.map((i) => i.id));
  return { word: hits.length === 1 ? hits[0].name.toLowerCase() : `${used.join(' ')}${kind ? ` ${kind[1]}` : ''}`, hit: (i) => ids.has(i.id) };
}

/** "Peacoat", "docs", "air force 1s": no everyday word above, but still a kind of clothing. */
function nicknamed(phrase: string): (typeof WORDS)[number] | undefined {
  const shape = shapeIn(phrase);
  return shape && [/./, WORDS.find(([, , hit]) => hit({ shape, category: SHAPES[shape].category, name: '' } as Item))?.[1] ?? SHAPES[shape].label.toLowerCase(), (i) => i.shape === shape];
}

/** "the black jeans" → the pieces meant. A full name wins, then color plus kind, then either alone. */
export function meant(said: string, closet: Item[]): Meant | undefined {
  // "Dress nicer" is something to do, not something to own.
  const phrase = said.replace(/\bdress(?=(?: \w+)? (?:nice|nicer|better|smart|smarter|up|down|well|like|code|warm|warmer|warmly|for)\b)/g, '');
  const full = [...closet].sort((a, b) => b.name.length - a.name.length).find((i) => phrase.includes(i.name.toLowerCase()));
  if (full) return { word: full.name.toLowerCase(), hit: (i) => i.id === full.id };
  const own = byItsName(phrase, closet);
  if (own) return own;
  const kind = WORDS.find(([re]) => re.test(phrase)) ?? nicknamed(phrase);
  const color = PALETTE.map((p) => p.name.toLowerCase()).sort((a, b) => b.length - a.length).find((c) => new RegExp(`\\b${c}\\b`).test(phrase.replace('gray', 'grey')));
  const inColor = (i: Item) => colorName(i.color).toLowerCase() === color || (!!color && new RegExp(`\\b${color}\\b`).test(i.name.toLowerCase()));
  if (kind && color) return { word: `${color} ${kind[1]}`, hit: (i) => kind[2](i) && inColor(i) };
  const other = !color && kind ? colorsIn(phrase)[0] : undefined;
  if (kind && other) return { word: `${other} ${kind[1]}`, hit: (i) => kind[2](i) && familyOf(other).includes(colorName(i.color)) };
  if (kind) return { word: kind[1], hit: kind[2] };
  if (color) return { word: color, hit: inColor };
  // "Maroon" and "emerald" have no swatch of their own, so the nearest ones count.
  const near = colorsIn(phrase)[0];
  if (near && familyOf(near)) return { word: near, hit: (i) => familyOf(near).includes(colorName(i.color)) };
  return undefined;
}


/** The palette names behind a plain color word. */
const FAMILY: Record<string, string[]> = {
  black: ['Black', 'Charcoal'], white: ['White', 'Cream'], cream: ['Cream', 'White', 'Beige'], beige: ['Beige', 'Cream', 'Camel', 'Tan'], tan: ['Tan', 'Camel', 'Beige'], camel: ['Camel', 'Tan', 'Beige'],
  brown: ['Brown', 'Tan', 'Camel', 'Rust'], grey: ['Grey', 'Charcoal'], blue: ['Sky blue', 'Light denim', 'Denim', 'Cobalt', 'Indigo', 'Navy', 'Teal'], navy: ['Navy', 'Indigo'], denim: ['Denim', 'Light denim', 'Indigo'],
  green: ['Green', 'Olive', 'Sage', 'Forest', 'Teal'], teal: ['Teal'], red: ['Red', 'Burgundy'], burgundy: ['Burgundy', 'Red'], pink: ['Pink'], purple: ['Purple', 'Lavender'], lavender: ['Lavender', 'Purple'], yellow: ['Yellow', 'Mustard'], orange: ['Orange', 'Rust', 'Terracotta'],
  olive: ['Olive', 'Forest'], khaki: ['Beige', 'Tan', 'Olive'], sage: ['Sage', 'Olive'], emerald: ['Green', 'Forest'], rust: ['Rust', 'Terracotta', 'Orange'], terracotta: ['Terracotta', 'Rust'], mustard: ['Mustard', 'Yellow'], cobalt: ['Cobalt', 'Navy'], charcoal: ['Charcoal', 'Black', 'Grey'], maroon: ['Burgundy', 'Red'],
};
const COLOR = Object.keys(FAMILY).join('|');

/** Weather, time of year and colors someone mentioned. They hold for the whole conversation about an outfit. */
export interface Scene {
  season?: Season;
  snow?: boolean;
  /** Around freezing or below: a sweater under the coat, not a tee. */
  frozen?: boolean;
  rain?: boolean;
  wind?: boolean;
  /** Exercise indoors: shorts are fine in January. */
  gym?: boolean;
  /** Under 68 °F: too cool for bare legs. */
  cool?: boolean;
  /** At home or on camera: no coat needed. */
  indoors?: boolean;
  /** On the sand or in the water, on the slopes, or getting married yourself. */
  swim?: boolean;
  ski?: boolean;
  bride?: boolean;
  xmas?: boolean;
  /** Work, prayer, a goodbye, a judge: covered up and nothing loud. */
  proper?: boolean;
  /** Moving outdoors or at the gym: trousers, flat shoes, nothing precious. */
  active?: boolean;
  /** Weddings, parties, a night out: dress up and have fun with it. */
  festive?: boolean;
  /** Pieces in the asked color; `word` is how to say it, `all` when it should be head to toe. */
  color?: { word: string; all: boolean; hit: (i: Item) => boolean };
  /** A look asked for by name: "old money", "dark academia". */
  taste?: Taste;
}

const fahrenheit = () => {
  try {
    return /-US$/.test(navigator.language);
  } catch {
    return true;
  }
};

const SEASON_WORDS: [RegExp, Season][] = [
  [/\bheat ?wave|\bhot (?:out|outside|day|weather|today)|\b(?:so|really|very|super|its|it's|be|too) hot\b|\bboiling|\bhumid|\bscorching|\bsweltering|\bbeach|\bpool\b|\bsummer|\b(?:memorial|labou?r|independence) day\b|\bjune\b|\bjuly\b|\baugust\b|\btropical/, 'summer'],
  [/\bsnow|\bblizzard|\bfreezing|\bwinter|\bdecember\b|\bjanuary\b|\bfebruary\b|\bski(?:ing)?\b|\bicy\b|\bchristmas|\bnew year|\bcold (?:out|outside|day|weather|today|but|and|as)|^cold\b/, 'winter'],
  [/\bautumn|\b(?:in|this|for) (?:the )?fall\b|\bfall (?:outfit|look|day|weather|wedding)|\bseptember\b|\boctober\b|\bnovember\b|\bthanksgiving|\bchilly/, 'fall'],
  [/\b(?:in|this|for) (?:the )?spring\b|\bspring (?:outfit|look|day|weather|wedding|break)|\bin (?:march|april|may)\b|\beaster\b/, 'spring'],
];

export const MOURNING = /\bfuneral|\bmemorial(?: service)?\b(?! day| weekend)|\b(?:a|the|his|her|their|\w\w+'?s) wake\b(?! up)|\bburial\b|\bshiva\b/;
/** Places that are warm, or cold, whatever month it is here. */
const HOT = /\b(?:miami|florida|orlando|hawaii|honolulu|maui|cancun|cancún|tulum|mexico|bahamas|jamaica|caribbean|aruba|puerto rico|dominican|bali|thailand|bangkok|phuket|singapore|vietnam|philippines|maldives|dubai|abu dhabi|cairo|egypt|brazil|rio|costa rica|colombia|india|goa|mumbai|tropical|tropics|cruise|beach|island)\b/;
const COLD = /\b(?:iceland|reykjavik|alaska|greenland|antarctica|lapland|ski(?:ing)?|snowboard\w*)\b/;
export function climateOf(question: string): Season | undefined {
  const q = question.toLowerCase();
  return HOT.test(q) ? 'summer' : COLD.test(q) ? 'winter' : undefined;
}
/** The warm or cold place itself, as they wrote it. */
export const placeOf = (question: string) => (HOT.exec(question.toLowerCase()) ?? COLD.exec(question.toLowerCase()))?.[0];

export function sceneIn(question: string): Scene {
  const q = question.toLowerCase().replace(/’/g, "'").replace(/gray/g, 'grey');
  const scene: Scene = {};
  const t = q.match(/(-?\d{1,3}) ?(?:°|degrees?\b|deg\b) ?(f|c)?(?![a-z])/);
  if (t) {
    const n = Number(t[1]);
    const f = t[2] === 'f' || (t[2] !== 'c' && (n > 45 || fahrenheit())) ? n : n * 1.8 + 32;
    scene.season = f >= 76 ? 'summer' : f >= 60 ? 'spring' : f >= 46 ? 'fall' : 'winter';
    if (f < 68) scene.cool = true;
    if (f <= 34) scene.frozen = true;
  } else scene.season = SEASON_WORDS.find(([re]) => re.test(q))?.[1] ?? climateOf(q);
  const taste = tasteIn(q);
  if (taste) scene.taste = taste;
  if (/\bsnow|\bblizzard|\bicy\b/.test(q)) scene.snow = true;
  if (/\bfreezing\b(?! rain)|\bbelow zero\b|\bsub-?zero\b|\bfrostbite|\barctic\b|\b(?:ice|snow)[- ]?(?:skat|board)|\bski(?:ing)?\b|\bsledding\b/.test(q)) scene.frozen = true;
  if (/\brain(?:y|ing|s)?\b(?! ?(?:coat|jacket|boot))|\bpouring|\bstorm|\bdrizzl/.test(q)) scene.rain = true;
  if (/\bbeach\b(?! wedding)|\bpool\b|\bswim|\bwater ?park\b|\blake (?:day|house)\b|\bsnorkel|\bsurf/.test(q)) scene.swim = true;
  if (/\bchristmas\b|\bxmas\b|\bugly (?:christmas )?sweater\b|\bholiday (?:party|sweater)\b/.test(q)) scene.xmas = true;
  if (/\boffice\b|\b(?:to|for|at) work\b|\bworkday\b|\binterview|\bfuneral|\bmemorial service\b|\bwake\b(?! up)|\bchurch\b|\bmosque\b|\btemple\b|\bsynagogue\b|\bmass\b|\bcourt\b|\bmeeting\b|\bpresentation\b|\bschool\b(?! dance)|\bmeet(?:ing)? (?:his|her|their|the|my) \w*(?:parents|mom|dad|family|in-?laws)\b|\bgraduation\b|\bconference\b/.test(q)) scene.proper = true;
  if (/\bgym\b|\bworkout|\bhik(?:e|ing)\b|\btrail\b|\bclimbing\b|\b(?:go(?:ing)? )?(?:for a )?(?:run|jog)(?:ning|ging)?\b(?! (?:late|out|errands|into|to))|\byoga|\bpilates|\bcamping\b|\bbik(?:e|ing)\b|\bcycling\b|\b(?:playing|play) (?:soccer|football|basketball|tennis|volleyball|golf)\b/.test(q)) scene.active = true;
  if (/\bski(?:ing)?\b|\bsnowboard|\bsledding\b|\bsnow (?:day|tubing)\b|\bsnowball\b/.test(q)) scene.ski = true;
  if (/\bmy (?:own )?wedding\b|\bi'?m (?:getting married|the bride)\b/.test(q)) scene.bride = true;
  if (/\bwindy?\b|\bbreezy\b|\bgusty\b/.test(q)) scene.wind = true;
  if (/\bwedding|\bcocktail|\bpart(y|ies)\b|\bprom\b|\bgala\b|\bgraduation|\bgoing out\b|\bnight out\b|\bclub(bing)?\b|\bnew year|\bbirthday|\bopera\b|\bsymphony\b|\bballet\b(?! flats?)|\bphilharmonic\b|\bbroadway\b/.test(q)) scene.festive = true;
  if (/\bgym\b|\bworkout|\byoga|\bpilates|\bspin class|\bbasketball|\bdance/.test(q)) scene.gym = true;
  if (/\bzoom\b|\bvideo call|\bat home\b|\b(?:at|to|in) (?:my|our) (?:own )?(?:house|home|place|apartment|flat)\b|\bhosting\b|\bcoming over\b|\bfrom home\b|\bsick day\b|\blazy (?:day|sunday|saturday|morning)\b|\blaundry day\b|\bwfh\b|\bloung|\b(?:staying|stay|day|night) in\b(?! (?:the|a|my))/.test(q)) scene.indoors = true;
  const c =
    q.match(new RegExp(`\\b(all|head to toe|head-to-toe|monochrome|monochromatic|tonal|only)[ -](?:in )?(${COLOR})\\b`)) ??
    q.match(new RegExp(`\\b(something|wear|dressed|outfit|look|dress me)(?: all)? in (?:all )?(${COLOR})\\b(?! \\w)`)) ??
    q.match(new RegExp(`\\b(something|wearing|wear|a|an) (${COLOR})(?: (?:outfit|look|fit)|$|[?.!,])`));
  const theme = /\bst\.? patrick/.test(q) ? ['', 'all', 'green'] : c ? undefined : /\bpart(?:y|ies)\b/.test(q) ? q.match(new RegExp(`\\b(all[ -])?(${COLOR}) (?:themed? |only |out )?part(?:y|ies)\\b`)) : undefined;
  const liked = theme ? [theme[0], theme[2] === 'green' ? 'something' : 'all', theme[2]] : c ?? q.match(new RegExp(`\\b(he|she|they|i) (?:really )?(?:likes?|loves?) (${COLOR})\\b(?! \\w)`));
  // "Nothing bright" and "less colorful" ask for the opposite of "bright" and "colorful".
  const quiet = /\b(?:nothing|less|not|no|without|isn'?t|minus)(?: (?:so|too|as|that|anything|very|really|any|all))* (?:bright|colou?rful|loud|flashy|bold|vivid|bright colou?rs|colou?r)\b|\b(?:too|so) (?:bright|colou?rful|loud|flashy|bold|vivid)\b|\b(?:muted|subdued|quieter|duller) ?(?:colou?rs?|tones?)?\b/.test(q);
  const darker = /\bdarker\b(?! (?:than|jeans|wash|denim))|\b(?:something|dress|dressed|all|in|wear|wearing) dark(?: colou?rs)?$|\b(?:only )?dark colou?rs\b/.test(q);
  if ((quiet || darker) && MOURNING.test(q)) scene.color = { word: 'dark', all: false, hit: (i) => ['Black', 'Charcoal', 'Navy', 'Indigo'].includes(colorName(i.color)) };
  else if (quiet) scene.color = { word: 'quiet', all: true, hit: (i) => isNeutral(i.color) };
  else if (darker) scene.color = { word: 'darker', all: true, hit: (i) => ['Black', 'Charcoal', 'Navy', 'Indigo', 'Brown', 'Dark brown', 'Burgundy', 'Forest'].includes(colorName(i.color)) };
  else if (/\b(?:just |only )?(?:one|a single|1) (?:bright|colou?rful|bold|loud) (?:piece|thing|item|one)\b|\b(?:just|only) (?:a |one )?pop of colou?r\b/.test(q)) scene.color = { word: 'one bright', all: false, hit: (i) => !isNeutral(i.color) };
  else if (liked) {
    const c = liked;
    const names = FAMILY[c[2]];
    scene.color = { word: c[2], all: /all|head|mono|tonal|only|dressed/.test(c[1]), hit: (i) => names.includes(colorName(i.color)) };
  } else if (/\bmore (?:fun|interesting|playful|exciting)\b|\bless (?:boring|plain|basic|bland)\b|\b(?:too|so|kinda|bit) (?:boring|plain|basic|bland)\b(?!.*\bcloset\b)|\badd (?:some |more |a bit of |a little )?colou?r\b|\bcolou?rful|\bbright|\bpop of colou?r|\bmake it pop\b|\bmore colou?r\b/.test(q)) scene.color = { word: 'color', all: false, hit: (i) => !isNeutral(i.color) };
  else if (/\bmonochrom|\btonal\b|\bone colou?r\b/.test(q)) scene.color = { word: 'black', all: true, hit: (i) => FAMILY.black.includes(colorName(i.color)) };
  else if (/\bneutrals?\b/.test(q)) scene.color = { word: 'neutrals', all: true, hit: (i) => isNeutral(i.color) };
  else if (MOURNING.test(q)) scene.color = { word: 'dark', all: false, hit: (i) => ['Black', 'Charcoal', 'Navy', 'Indigo'].includes(colorName(i.color)) };
  return scene;
}

export const familyOf = (word: string) => FAMILY[word];
export const colorsIn = (q: string) => [...new Set([...q.replace(/gray/g, 'grey').matchAll(new RegExp(`\\b(${COLOR})\\b`, 'g'))].map((m) => m[1]))];
