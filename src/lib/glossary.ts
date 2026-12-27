/** Clothing words people hear and don't know. Each line says what sets the thing apart. */
const TERMS: [RegExp, string, string][] = [
  [/henleys?/, 'A henley', 'a tee with a short row of buttons at the neck and no collar'],
  [/polos?(?: shirts?)?/, 'A polo', 'a knit shirt with a soft collar and two or three buttons'],
  [/oxford shirts?|ocbds?/, 'An oxford shirt', 'made of thick, slightly textured cotton, usually with a button-down collar'],
  [/oxfords?(?: shoes?)?/, 'Oxfords', 'the dressiest lace-up shoes: the lacing is closed and sits flat against the foot'],
  [/derb(?:y|ies)(?: shoes?)?/, 'Derbies', 'lace-up shoes with open lacing, so they’re roomier and a little less formal'],
  [/brogues?/, 'Brogues', 'shoes with small punched holes in the leather. The more holes, the more casual'],
  [/loafers?/, 'Loafers', 'slip-on leather shoes with a real sole and a low heel, smart enough for trousers'],
  [/mocc?ass?ins?/, 'Moccasins', 'soft slip-ons with a stitched, puckered toe and a thin sole, for casual days'],
  [/driving shoes?|drivers/, 'Driving shoes', 'moccasins with rubber dots on the sole'],
  [/monk ?straps?/, 'Monk straps', 'dress shoes that close with a buckle instead of laces'],
  [/chelsea boots?|chelseas/, 'Chelsea boots', 'ankle boots with no laces and stretchy panels at the sides'],
  [/chukkas?(?: boots?)?/, 'Chukkas', 'ankle boots with two or three pairs of laces, usually suede'],
  [/desert boots?/, 'Desert boots', 'chukkas in suede with a soft rubber sole'],
  [/combat boots?/, 'Combat boots', 'tall lace-ups with a chunky sole'],
  [/mules?/, 'Mules', 'shoes with a closed front and no back'],
  [/slingbacks?/, 'Slingbacks', 'shoes held on by a strap behind the heel'],
  [/pumps?/, 'Pumps', 'closed, slip-on heels with a low-cut front'],
  [/kitten heels?/, 'Kitten heels', 'short, thin heels, about two inches at most'],
  [/espadrilles?/, 'Espadrilles', 'canvas shoes with a rope sole, for summer'],
  [/blazers?/, 'A blazer', 'a single tailored jacket, worn with trousers that don’t match'],
  [/sport ?coats?|sports? jackets?/, 'A sport coat', 'like a blazer but in a rougher or patterned cloth, so more casual'],
  [/suit jackets?/, 'A suit jacket', 'cut from the same cloth as its trousers, thinner and smoother, and looks odd without them'],
  [/tuxedos?|tux|dinner jackets?/, 'A tuxedo', 'a suit with satin on the lapels, worn with a bow tie in the evening'],
  [/trench(?: coats?)?|trenches/, 'A trench', 'a light, belted cotton coat for rain and spring'],
  [/overcoats?|topcoats?/, 'An overcoat', 'a long wool coat for winter, made to go over a jacket'],
  [/pea ?coats?/, 'A peacoat', 'a short, thick wool coat with two rows of big buttons'],
  [/duffle(?: coats?)?/, 'A duffle coat', 'a hooded wool coat closed with wooden toggles'],
  [/parkas?/, 'A parka', 'a long, hooded, padded coat for real cold'],
  [/puffers?(?: jackets?)?/, 'A puffer', 'a jacket quilted into pockets of down or filling'],
  [/bombers?(?: jackets?)?/, 'A bomber', 'a short zip jacket with ribbed cuffs and hem'],
  [/shackets?|overshirts?/, 'An overshirt', 'a thick shirt worn open as a light jacket'],
  [/chore (?:coats?|jackets?)/, 'A chore coat', 'a boxy cotton work jacket with big patch pockets'],
  [/anoraks?/, 'An anorak', 'a light hooded jacket you pull on over your head'],
  [/windbreakers?/, 'A windbreaker', 'a thin, unlined jacket that stops wind and a little rain'],
  [/cardigans?/, 'A cardigan', 'a sweater that opens at the front'],
  [/crew ?necks?/, 'A crew neck', 'a plain round neckline that sits close to the neck'],
  [/turtle ?necks?|roll ?necks?/, 'A turtleneck', 'a sweater with a high collar that folds over'],
  [/mock ?necks?/, 'A mock neck', 'a high collar that stands up without folding'],
  [/quarter[- ]zips?|half[- ]zips?/, 'A quarter zip', 'a sweater with a short zip at the neck'],
  [/raglans?/, 'Raglan', 'a sleeve that runs in one piece up to the collar, like on a baseball tee'],
  [/camisoles?|camis?/, 'A camisole', 'a light top with thin straps'],
  [/chinos?/, 'Chinos', 'light cotton trousers, dressier than jeans and calmer than suit trousers'],
  [/slacks|dress (?:pants|trousers)/, 'Dress trousers', 'smooth wool or a wool look, usually with a crease down the front'],
  [/corduroys?|cords/, 'Corduroy', 'thick cotton with soft raised lines, best in fall and winter'],
  [/(?:selvedge|selvage|raw)(?: denim| jeans)?/, 'Selvedge denim', 'woven on narrow looms with a finished edge. It starts stiff and fades to your shape'],
  [/bootcuts?/, 'Bootcut', 'fitted to the knee, then opening slightly at the hem'],
  [/flares?|bell ?bottoms?/, 'Flares', 'trousers fitted to the knee that then open wide'],
  [/straight[- ](?:leg|cut|fit)s?/, 'Straight leg', 'the same width from thigh to hem'],
  [/tapered(?: (?:leg|fit))?/, 'Tapered', 'roomy at the thigh and narrow at the ankle'],
  [/slim[- ]?fits?/, 'Slim fit', 'close to the leg without gripping it'],
  [/skinny(?: (?:jeans|fit))?/, 'Skinny', 'tight all the way down'],
  [/culottes?/, 'Culottes', 'wide trousers that stop at mid-calf and look like a skirt'],
  [/midi(?: (?:skirts?|dress(?:es)?))?/, 'Midi', 'a hem between the knee and the ankle'],
  [/maxi(?: (?:skirts?|dress(?:es)?))?/, 'Maxi', 'a hem that reaches the ankle'],
  [/a[- ]line(?: (?:skirts?|dress(?:es)?))?/, 'A-line', 'narrow at the waist and wider toward the hem'],
  [/pencil skirts?/, 'A pencil skirt', 'straight and close-fitting down to the knee'],
  [/slip dress(?:es)?/, 'A slip dress', 'a simple, silky dress with thin straps'],
  [/wrap dress(?:es)?/, 'A wrap dress', 'one that crosses in front and ties at the waist'],
  [/sheath(?: dress(?:es)?)?/, 'A sheath dress', 'straight and fitted, with no seam at the waist'],
  [/merino(?: wool)?/, 'Merino', 'fine, soft sheep’s wool that rarely itches and holds no smell'],
  [/cashmere/, 'Cashmere', 'goat hair: softer, lighter and warmer than sheep’s wool, and quicker to pill'],
  [/linen/, 'Linen', 'made from flax. Cool, airy and always a little creased'],
  [/viscose|rayon/, 'Viscose', 'made from wood pulp. It drapes like silk and shrinks if you wash it hot'],
  [/polyester/, 'Polyester', 'a plastic fiber: tough and wrinkle-free, but it holds heat and smells'],
  [/suede/, 'Suede', 'the soft, fuzzy inner side of leather. Keep it out of the rain'],
  [/nubuck/, 'Nubuck', 'leather sanded on the outside, so it looks like suede but wears harder'],
  [/tweed/, 'Tweed', 'thick, rough, flecked wool for cold days'],
  [/flannel/, 'Flannel', 'cotton or wool brushed until it’s soft. The check is separate: that’s plaid'],
  [/plaid|tartan/, 'Plaid', 'a pattern of crossing stripes in several colors'],
  [/gingham/, 'Gingham', 'an even check in white and one color'],
  [/houndstooth/, 'Houndstooth', 'a small, jagged two-color check'],
  [/herringbone/, 'Herringbone', 'a weave of tiny zigzags, like fish bones'],
  // What invitations and offices ask for.
  [/semi[- ]?formal(?: attire| wear)?/, 'Semi-formal', 'one step below formal: a dark suit, or a dressy dress or jumpsuit. A tie is nice but often optional'],
  [/formal(?: attire| wear)?/, 'Formal', 'a dark suit and tie, or a long or elegant knee-length dress, with proper shoes'],
  [/festive(?: attire)?|holiday attire/, 'Festive', 'cocktail clothes with a bit of fun: velvet, some shine, or one strong color'],
  [/creative black tie/, 'Creative black tie', 'black tie with one personal twist, like a velvet jacket, a colored bow tie or a dress in a bold print'],
  [/white tie/, 'White tie', 'the most formal of all: a black tailcoat with a white bow tie, or a floor-length ball gown. Most people rent it'],
  [/(?:resort|island|beach|tropical)(?: casual| chic| wear| attire)?/, 'Resort casual', 'light and easy: linen, a loose shirt or a sundress, with loafers or nice sandals. No swimwear at the table'],
  [/dressy casual(?: attire)?/, 'Dressy casual', 'dark jeans or chinos, or a simple dress, with one sharper piece on top and clean shoes'],
  [/casual(?: attire| wear)?/, 'Casual', 'whatever you’d wear to lunch with friends, as long as it’s clean and has no holes: jeans, a tee or a knit, sneakers'],
  [/casual fridays?/, 'Casual Friday', 'a day off from the suit, not from work: dark jeans, a shirt or a knit, clean shoes'],
  [/business (?:formal|professional)(?: attire)?/, 'Business professional', 'a suit, or a tailored dress or skirt with a jacket, in navy, grey or black, with closed leather shoes'],
  [/garden party(?: attire)?/, 'Garden party attire', 'light colors and prints: a floral dress, or a light blazer with chinos. Skip thin heels, they sink in grass'],
  [/come as you are/, 'Come as you are', 'what it says: no dress code. Clean and comfortable is enough'],
  [/(?:tonal|monochrom(?:e|atic))(?: (?:outfit|look|dressing))?/, 'Tonal', 'several shades of one color in the same outfit, like navy with light blue'],
  [/colou?r[- ]block(?:ing|ed)?/, 'Color blocking', 'two or three big areas of solid, strong color side by side, with no prints'],
  [/pinstripes?/, 'Pinstripe', 'very thin, pale stripes on dark cloth'],
];

const find = (word: string) => TERMS.find(([re]) => new RegExp(`^(?:${re.source})$`).test(word.trim().replace(/^(?:an?|the|some) /, '')));
const line = ([, name, what]: (typeof TERMS)[number]) => `${name} ${/s$/.test(name) && !/^(?:A|An) |^Canvas/.test(name) ? 'are' : 'is'} ${what}.`;

/** "What's a henley", "loafers vs moccasins". */
export function meaning(question: string): string | undefined {
  const q = question.toLowerCase().replace(/’/g, "'").replace(/[?!.\s]+$/, '').replace(/^(?:(?:hey|so|ok|okay|wait|um) )+/, '');
  const two = /^(?:what(?:'?s| is| are)? (?:the )?|is there an? )?(?:difference|diff) between (.+?) (?:and|vs\.?|or) (.+)$/.exec(q) ?? /^(?:what(?:'?s| is|s) )?(.+?) (?:vs\.?|versus) (.+)$/.exec(q) ?? /^(?:are|is) (.+?) (?:and|the same (?:thing )?as) (.+?)(?: the same(?: thing)?)?$/.exec(q);
  if (two) {
    const [a, b] = [find(two[1]), find(two[2])];
    return a && b && a !== b ? `${line(a)} ${line(b)}` : undefined;
  }
  const one = /^(?:what (?:exactly )?(?:is|are)|what'?s|whats|define|explain|what does) (.+?)(?: mean)?(?: exactly)?$/.exec(q)?.[1];
  const t = one && find(one);
  return t ? line(t) : undefined;
}

const CODES: [RegExp, string][] = [
  [/semi[- ]?formal/, 'a semi formal event'],
  [/festive|holiday attire/, 'a cocktail party'],
  [/business (?:formal|professional)/, 'a formal business meeting'],
  [/black tie|white tie|\bformal/, 'a formal event'],
  [/resort|island|beach|tropical/, 'a summer dinner at a resort'],
  [/garden party/, 'a garden party'],
  [/dressy casual|casual friday/, 'a smart casual day at the office'],
  [/cocktail/, 'a cocktail party'],
  [/smart casual|business casual/, 'a smart casual event'],
  [/\bcasual/, 'a casual day out'],
];
/** "What is festive attire", then "what should I wear for that": what to dress them for. */
export const codeAsked = (question: string) => (/^(?:so |ok |hey )*what/i.test(question.trim()) ? CODES.find(([re]) => re.test(question.toLowerCase()))?.[1] : undefined);
