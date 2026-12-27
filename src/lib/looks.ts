import type { Item, Style } from '../types';
import { colorName } from './colors';

/** A look people ask for by name, and what in a closet belongs to it. */
export interface Taste {
  word: string;
  re: RegExp;
  style?: Style;
  /** What makes the look, in a sentence. */
  say: string;
  /** How much a piece belongs: 1 is the heart of it, 0 neutral, -1 spoils it. */
  fit: (i: Item) => number;
}

/** `yes` and `no` read the name and the shape; `hues` are the colors it lives in, and `off` the ones that break it. */
const taste = (re: RegExp, word: string, say: string, yes: RegExp, no: RegExp | undefined, hues: string[], style?: Style, off: string[] = []): [RegExp, Taste] => [
  re,
  {
    re,
    word, say, style,
    fit: (i) => {
      const what = `${i.name} ${i.shape}`.toLowerCase();
      const hue = colorName(i.color);
      return (no?.test(what) ? -1 : yes.test(what) ? 1 : 0) + (hues.includes(hue) ? 0.5 : off.includes(hue) ? -1.5 : 0);
    },
  },
];

const EARTH = ['Brown', 'Camel', 'Tan', 'Rust', 'Terracotta', 'Olive', 'Cream', 'Mustard'];
const SOFT = ['White', 'Cream', 'Beige', 'Sky blue', 'Camel'];
const DARK = ['Black', 'Charcoal'];
const PALE = ['White', 'Cream', 'Beige', 'Camel', 'Tan', 'Pink', 'Rose', 'Sky blue', 'Light denim', 'Lavender', 'Mustard', 'Yellow', 'Stone', 'Sand', 'Peach', 'Mint'];

const TASTES: [RegExp, Taste][] = [
  taste(/\bold money\b|\bquiet luxury\b|\bstealth wealth\b/, 'old money', 'Old money is plain, soft and well cut, with nothing shouting. ', /coat|knit|sweater|cashmere|loafer|trouser|chino|blazer|silk|oxford|polo/, /hoodie|beanie|cap\b|ripped|sneaker|graphic|canvas|jeans/, ['Camel', 'Cream', 'Navy', 'Beige', 'Grey', 'White', 'Brown'], 'smart'),
  taste(/\bclean (?:girl|outfit|look|fit|aesthetic)\b|\bthat girl\b|\bminimal(?:ist|istic)?\b(?! closet)/, 'clean and minimal', 'Clean and simple: few pieces, calm colors, nothing extra. ', /tee|knit|trouser|jean|blouse|shirt|flats|sneaker|slip/, /floral|print|stripe|graphic|beanie|ripped|scarf/, ['White', 'Cream', 'Beige', 'Grey', 'Black']),
  taste(/\bdark academia\b|\bacademia\b|\bscholar(?:ly)?\b/, 'dark academia', 'Dark academia is a library in fall: knits, long coats, brown leather. ', /coat|knit|sweater|cardigan|oxford|loafer|boot|trouser|corduroy|blazer|tweed|plaid|scarf|pleated/, /hoodie|sneaker|cap\b|shorts|sandal/, ['Brown', 'Burgundy', 'Forest', 'Charcoal', 'Navy', 'Camel', 'Black', 'Grey']),
  taste(/\bcoastal\b|\bnancy meyers\b|\bbeachy\b|\bnautical\b/, 'coastal', 'Coastal is easy and sun-washed: linen, soft knits, blue and white. ', /linen|knit|sweater|cardigan|stripe|chino|white|oxford|sandal|canvas|light-wash/, /leather jacket|hoodie|heel|satin|puffer/, SOFT.concat('Light denim', 'Denim')),
  taste(/\bparis(?:ian)?(?: (?:girl|style|chic|look))?$|\bparisian\b|\bfrench girl\b|\beffortless(?:ly)?\b/, 'Parisian', 'The Paris trick is one good coat, a simple top and something slightly undone. ', /trench|coat|blazer|stripe|breton|jean|flats|loafer|cardigan|silk|scarf|white/, /hoodie|graphic|track|running|cap\b/, ['Black', 'White', 'Cream', 'Navy', 'Beige', 'Camel']),
  taste(/\bstreet ?(?:wear|style)\b|\bskater\b|\bhype ?beast\b|\blike an? (?:rapper|skater|sneaker ?head)\b|\bhip.?hop\b/, 'streetwear', 'Streetwear starts with relaxed shapes and good sneakers. ', /hoodie|sneaker|beanie|cap\b|cargo|denim|jacket|boxy|tee|bomber|puffer|jean|graphic/, /loafer|blazer|heel|dress|oxford|coat|satin/, DARK),
  taste(/\bpreppy\b|\bivy(?: league)?\b|\bcountry club\b|\btennis core\b/, 'preppy', 'Preppy is neat and a little sporty: a collar, a knit and good shoes. ', /oxford|polo|chino|loafer|cable|cardigan|blazer|pleated|stripe|knit/, /hoodie|ripped|leather jacket|beanie|graphic/, ['Navy', 'White', 'Sky blue', 'Forest', 'Burgundy', 'Beige', 'Cream']),
  taste(/\bgrunge\b|\bedgy\b|\brock(?:er| chic| star|star)?\b(?! climb)|\bpunk\b/, 'edgy', 'Edgy is dark, a bit rough, and boots if you have them. ', /leather|boot|denim|jean|black|plaid|flannel|beanie|slip|band|graphic/, /chino|cardigan|floral|loafer|linen|camel/, DARK),
  taste(/\bgoth(?:ic)?\b|\bwitchy\b|\bvampire\b/, 'goth', 'All dark, with texture doing the work instead of color. ', /leather|boot|satin|velvet|lace|slip|black|long|maxi/, /white|chino|camel|denim|floral|sneaker/, DARK, undefined, PALE),
  taste(/\bboho\b|\bbohemian\b|\bhippie\b|\bfestival (?:look|outfit|vibe)/, 'boho', 'Boho is loose and warm: earthy colors, soft layers, a bit of pattern. ', /floral|linen|suede|sandal|crochet|maxi|midi|boot|denim|scarf|fringe|cardigan/, /blazer|hoodie|heel|trouser|oxford/, EARTH),
  taste(/\bcottage ?core\b|\bfairy ?core\b|\bprairie\b/, 'cottagecore', 'Cottagecore is soft and picnic-ready: florals, knits, natural colors. ', /floral|linen|cardigan|knit|sundress|midi|flats|blouse|cable/, /leather jacket|hoodie|black|cap\b|heel/, ['Cream', 'White', 'Sage', 'Pink', 'Beige', 'Terracotta', 'Camel']),
  taste(/\bcow ?(?:girl|boy)\b|\bwestern\b|\brodeo\b|\bcountry (?:concert|music|bar)\b|\bnashville\b/, 'western', 'Western is denim, leather and boots. Keep it to that and it isn’t a costume. ', /denim|jean|boot|suede|leather|chambray|fringe|white/, /heel|loafer|blazer|satin|hoodie|sneaker/, EARTH.concat('Denim', 'Indigo', 'Light denim')),
  taste(/\by2k\b|\b2000s\b|\bearly (?:2000s|aughts)\b/, 'Y2K', 'Y2K is playful: denim, a small bag, something shiny or bright. ', /denim|jean|skirt|satin|cap\b|baby|sneaker|platform|slip|heel|boxy/, /coat|loafer|oxford|chino|trouser/, ['Pink', 'Sky blue', 'Light denim', 'White', 'Lavender', 'Cobalt']),
  taste(/(?<!\b(?:in the|low|mid|high|upper|it's|its) )\b(?:80|90)'?s\b|\bninet(?:y|ies)\b|\beight(?:y|ies)\b(?! degrees)|\bretro\b|\bvintage\b(?! (?:store|shop))/, 'nineties', 'Think nineties: straight jeans, a plain tee or slip dress, and a big layer. ', /jean|denim|tee|slip|boot|white leather|sneaker|leather|flannel|plaid/, /chino|loafer|puffer/, ['Black', 'White', 'Denim', 'Indigo', 'Light denim', 'Grey']),
  taste(/\bjames bond\b|\b007\b|\bpeaky blinders\b|\bgentlem[ae]n(?:ly)?\b|\bdapper\b/, 'dapper', 'Dark, fitted and nothing extra: the shoes and the collar do the talking. ', /suit|blazer|dress shirt|oxford|loafer|coat|trouser|tie\b|watch/, /hoodie|sneaker|jean|tee|beanie|cap\b|canvas/, ['Navy', 'Charcoal', 'Black', 'Grey', 'White'], 'formal'),
  taste(/\bmob ?wife\b/, 'mob wife', 'Mob wife is black, leather, a big coat and heels, worn like you own the place. Add every piece of gold you have. ', /leather|fur|satin|heel|slip|black|boot|jewel|necklace|earring|sunglass|coat/, /hoodie|sneaker|canvas|beanie|linen|chino|floral|flats/, ['Black', 'Burgundy', 'Brown', 'Gold'], 'smart', ['Sky blue', 'Light denim', 'Lavender', 'Pink', 'Mint', 'Cream', 'White']),
  taste(/\btom ?boy(?:ish)?\b|\bmasc(?:uline)?\b|\bandrogynous\b/, 'tomboy', 'Tomboy is relaxed shapes and flat shoes. ', /tee|jean|hoodie|sneaker|boot|trouser|oxford|loafer|cargo|bomber|jacket|coat|cap\b|beanie|polo|flats/, /dress|skirt|heel|satin|floral|blouse|slip|jumpsuit/, []),
  taste(/\bbarbie(?:core)?\b/, 'Barbie', 'Barbie is pink first, then more pink. ', /pink|rose|fuchsia|magenta/, /hoodie|boot|chino|track/, ['Pink', 'Rose', 'Magenta'], undefined, ['Black', 'Brown', 'Charcoal']),
  taste(/\bballet ?core\b|\bballerina\b/, 'balletcore', 'Balletcore is a wrap of soft knit, a skirt that floats and flat shoes. ', /flats|cardigan|skirt|slip|satin|bodysuit|legging|knit/, /boot|hoodie|leather jacket|heel|jean|cap\b/, ['Pink', 'Cream', 'White', 'Black', 'Grey']),
  taste(/\boffice siren\b|\bcorporate (?:baddie|girlie|girl|chic)\b|\bpower dressing\b/, 'office siren', 'Sharp and close to the body: a neat top, a skirt or trousers with a crease, and a heel. ', /blouse|skirt|trouser|heel|blazer|satin|silk|pencil|oxford/, /hoodie|sneaker|jean|cap\b|beanie|scarf/, ['Black', 'White', 'Grey', 'Charcoal', 'Navy'], 'smart'),
  taste(/\b(?:coastal )?grand(?:ma|pa|mother|father)(?:core|'?s? (?:style|look|outfit|aesthetic|sweater))\b|\beclectic grandpa\b/, 'grandparent', 'Think of the good cardigan, soft trousers and sensible shoes. ', /cardigan|knit|sweater|loafer|corduroy|cord|pleated|scarf|flats|cable|vest|linen/, /leather jacket|heel|satin|hoodie|ripped/, EARTH.concat('Navy', 'Forest')),
  taste(/\bgorp ?core\b|\btech ?wear\b/, 'gorpcore', 'Hiking clothes in the city: a shell or puffer, easy trousers and shoes with grip. ', /puffer|shell|fleece|cargo|track|runner|boot|beanie|bomber|cap\b|hoodie/, /heel|satin|blazer|loafer|dress|skirt|silk/, ['Olive', 'Black', 'Charcoal', 'Forest', 'Rust']),
  taste(/\bathleisure\b|\bmodel off duty\b|\boff[- ]duty\b/, 'off-duty', 'Off-duty is comfy clothes with one sharp piece on top. ', /hoodie|legging|track|sneaker|coat|cap\b|tee|jean|trench|sweat/, /heel|satin|oxford|dress/, ['Black', 'Grey', 'White', 'Beige', 'Camel', 'Charcoal']),
  taste(/\b(?:romantic|girly|feminine|coquette|soft girl|flowy|flowing)\b/, 'soft', 'Soft and light, with something that moves when you walk. ', /dress|skirt|satin|silk|blouse|floral|cardigan|flats|slip|lace/, /hoodie|boot|leather jacket|cap\b|beanie|track|jean/, ['Pink', 'Cream', 'White', 'Lavender', 'Beige']),
];

export const tasteIn = (q: string): Taste | undefined => TASTES.find(([re]) => re.test(q))?.[1];
/** How well a whole outfit matches the look. Every piece that belongs counts, so a jacket that fits it is a plus. */
export const tasteOf = (t: Taste, items: Item[]) => items.reduce((n, i) => n + t.fit(i), 0) / 4;
