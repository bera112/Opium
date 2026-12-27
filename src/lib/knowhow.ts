import { harmony, PALETTE } from './colors';
import { colorsIn, familyOf } from './words';

/**
 * What a stylist knows by heart: caring for clothes, dress codes, what goes with what.
 * Answers these on the phone, without the AI. First match wins.
 */
const FACTS: [RegExp, string][] = [
  // Stains: act fast, blot, cool water. Heat sets most of them.
  [/(wine|berry|juice).*(stain|spill|shirt|tee|on my|out of)|(stain|spill|spilled).*(wine|berry|juice)/, 'Blot it, don’t rub. Cover it with salt to draw the wine out, rinse with cold water from the back, then soak in cool water with a little dish soap and white vinegar. Keep it out of the dryer until it’s gone: heat sets it.'],
  [/(coffee|tea)\b.*(stain|spill)|(stain|spill|spilled).*(coffee|tea)\b/, 'Rinse it with cold water from the back right away. Dab on a little dish soap mixed with white vinegar, wait ten minutes, rinse, then wash as usual. Don’t tumble dry until the mark is gone.'],
  [/(oil|grease|butter|sauce)\b.*(stain|spill|on my|out of)|(stain|spill|spilled).*(oil|grease|butter|sauce)/, 'Cover it with baking soda or cornstarch for 20 minutes to soak up the oil, brush it off, then rub in dish soap and wash as warm as the label allows.'],
  [/\bblood\b/, 'Cold water only, and soon: hot water sets blood. Soak, rub in a little soap, rinse and repeat. On white cotton, 3% hydrogen peroxide helps with what’s left.'],
  [/\bink\b|\bpen (mark|stain)/, 'Put a paper towel underneath and dab with rubbing alcohol on a cotton pad, moving to a clean spot as it lifts. Rinse and wash. Test a hidden spot first.'],
  [/(sweat|deodorant|armpit|yellowed).*(stain|mark|shirt|tee)|(stain|mark).*(sweat|deodorant|armpit)/, 'Mix baking soda with a little water into a paste, rub it in, leave it 30 minutes, then wash. Skip chlorine bleach: it can turn sweat marks yellower.'],
  [/\bgrass\b.*stain|stain.*\bgrass\b|\bmud\b/, 'Let mud dry and brush it off first. Then work in liquid detergent, leave it 15 minutes and wash. Grass marks respond well to a little white vinegar before the detergent.'],
  [/(makeup|lipstick|foundation).*(stain|on my|out of|off)|(stain|got).*(makeup|lipstick|foundation)/, 'Dab with micellar water or dish soap on a clean cloth, working from the edge in. Rinse with cool water, then wash as usual.'],
  [/\bstain|\bspill/, 'Blot it, rinse with cold water from the back, and dab in a little dish soap. Wash as usual, but don’t tumble dry until it’s gone: heat sets stains.'],
  // Washing by material.
  [/(wash|clean|\bcare\b|dry|shrink|shrunk).*(wool|cashmere|sweater|knit|jumper)|(wool|cashmere|sweater|knit).*(wash|clean|\bcare\b|shrink|shrunk)/, 'Wash it rarely: airing it out is often enough. When it needs it, wash by hand in cool water with wool detergent, press the water out in a towel without wringing, and dry it flat. Heat and spinning are what shrink wool.'],
  [/(wash|clean|\bcare\b).*(jeans|denim)|(jeans|denim).*(wash|clean|\bcare\b|fad)/, 'Every five to ten wears is plenty. Turn them inside out, wash cold and hang them to dry. That keeps the color and the shape.'],
  [/(wash|clean|\bcare\b|protect).*suede|suede.*(wash|clean|\bcare\b|protect|wet|rain)/, 'Keep suede away from water. Let marks dry, then brush them out with a suede brush or a clean eraser. A protector spray before the first wear saves most of the work.'],
  [/(wash|clean|\bcare\b|condition).*leather|leather.*(wash|clean|\bcare\b|condition|crack)/, 'Wipe leather with a barely damp cloth and let it dry away from heat. Use a leather conditioner two or three times a year so it doesn’t crack.'],
  [/(wash|clean|whiten|get .* white).*(sneakers|trainers|shoes)|(sneakers|trainers|shoes).*(clean|wash|dirty|yellow)/, 'Take the laces out, brush off dry dirt, then scrub with an old toothbrush, warm water and a little dish soap. Stuff them with paper and let them air dry. The washing machine and the radiator loosen the glue.'],
  [/(wash|clean|\bcare\b|iron).*(silk|satin)|(silk|satin).*(wash|clean|\bcare\b|iron)/, 'Hand wash silk in cool water with a mild detergent, don’t wring it, and dry it in the shade. Iron it inside out on low while it’s slightly damp.'],
  [/(wash|clean|\bcare\b|iron|wrinkl|crease).*linen|linen.*(wash|clean|\bcare\b|iron|wrinkl|crease)/, 'Wash linen cool and hang it up damp so gravity does the work. Iron it while it’s still a little damp. A few creases are part of the look.'],
  [/(wash|clean).*(puffer|down jacket|down coat)|(puffer|down (jacket|coat)).*(wash|clean)/, 'Wash it alone on a gentle, cool cycle with down detergent. Tumble dry on low with two or three clean tennis balls until every clump is gone. That can take a few rounds.'],
  [/(wash|dry|clean).*(black|dark)|(black|dark).*(fade|fading)/, 'Wash dark clothes inside out in cold water with other darks, and hang them to dry out of the sun.'],
  [/(wash|clean).*(suit|blazer|coat)|(suit|blazer|coat).*(wash|clean)/, 'Brush it after wearing and air it overnight. Dry clean only when it’s really needed, once or twice a season. Steam takes out creases and most smells.'],
  [/\bpilling\b|\bpills\b|\bfuzz|\bbobbl/, 'Lay it flat and go over it lightly with a fabric shaver or a sweater comb. Washing it inside out keeps the pills from coming back so fast.'],
  [/\bwrinkle|\bcreases?\b|no iron|without (an )?iron/, 'No iron: hang it in the bathroom while you shower, then smooth it with your hands. Or put it in the dryer with a damp cloth for ten minutes and hang it up right away.'],
  [/\bsmell|\bodou?r|\bstink/, 'Air it overnight first. If it still smells, soak it for 30 minutes in cold water with a cup of white vinegar, then wash as usual.'],
  [/(how|when).*(wash|clean) (my |the )?(clothes|laundry)|laundry (tip|help)/, 'Separate darks from lights, wash cold, turn things inside out, and hang anything you love instead of drying it. Cold water is enough for most clothes and keeps the colors.'],
  [/(store|storing|storage|fold|put away).*(sweater|knit|wool|jumper|cashmere|clothes|coat)|\bmoths?\b/, 'Wash or air it first, since moths go for worn wool. Fold knits instead of hanging them so they don’t stretch, and keep them in a closed bag or box with cedar.'],
  // How to wear it.
  [/\bcuff|\broll (up )?(my |the )?(jeans|pants|trousers|sleeves)/, 'One or two narrow turns, about an inch each, ending just above the ankle bone. Slim jeans take a thin cuff, straight jeans can take a wider one. Show a little ankle or a clean sock, not a stack of fabric.'],
  [/\btuck/, 'Tuck shirts in with trousers and for anything smart. With jeans, a tee looks good tucked in just at the front. Leave anything with a straight, short hem out.'],
  [/(brown|black) (shoes|belt).*(brown|black) (belt|shoes)|match.*(belt|shoes).*(belt|shoes)/, 'Match your belt to your shoes when you’re dressed up: brown with brown, black with black. With jeans and sneakers nobody is checking.'],
  [/denim (on|with) denim|double denim|jean jacket.*jeans|denim jacket.*(with|and) (my )?jeans/, 'Yes, as long as the two blues are clearly different, like a light jacket with dark jeans. A plain tee between them keeps it calm.'],
  [/(sneakers|trainers).*\bsuit\b|\bsuit\b.*(sneakers|trainers)/, 'Yes, if they’re plain, clean leather ones, and the trousers end right at the shoe. Keep it for relaxed offices, dinners and parties. For an interview, a funeral or a formal wedding, wear leather shoes.'],
  [/socks.*(loafers|sandals)|(loafers|sandals).*socks/, 'No-show socks with loafers in warm weather, fine dark or ribbed socks when it’s cold. Socks with sandals only work if they look like you meant it: thick, plain and clean.'],
  // How it should fit.
  [/(how|where).*(blazer|suit|jacket|coat).*\bfit\b/, 'The shoulder seam ends where your shoulder does, and it closes without pulling into an X. Sleeves stop at the wrist bone, so a little shirt shows. A coat needs room for a sweater under it.'],
  [/(how|where).*(jeans|pants|trousers|chinos).*\bfit\b/, 'They stay up without a belt and you can slip two fingers in at the waist. No pulling across the front, and the hem just touches the shoe.'],
  [/(how|where).*(shirt|tee|top|sweater).*\bfit\b/, 'The seam sits at the edge of your shoulder, and you can pinch an inch or two of fabric on each side. It ends around the middle of your fly.'],
  [/colou?r (of )?(shoes|sneakers|boots).*(black) (pants|trousers|jeans)|(shoes|boots).*(go|match).*black (pants|trousers|jeans)/, 'Black is the smartest, and white sneakers make it relaxed. Brown works too if it’s clearly brown, like tan or chestnut.'],
  // Dress codes.
  [/(what|mean|define|explain).*business casual|business casual\?*$/, 'Business casual is trousers or chinos with a shirt, blouse or fine knit, and leather shoes or very clean plain sneakers. No tie, no hoodie, no shorts.'],
  [/(what|mean|define|explain).*smart casual|smart casual\?*$/, 'Smart casual mixes one dressy piece with relaxed ones: dark jeans with a shirt and loafers, or chinos with a knit and clean sneakers.'],
  [/(what|mean|define|explain).*cocktail|cocktail attire\?*$/, 'Cocktail means a dark suit with a shirt, or a dress around the knee. Dressier than dinner, less than a ball. Good shoes matter most.'],
  [/(what|mean|define|explain).*black tie|black tie\?*$/, 'Black tie is a dinner jacket with a bow tie, or a long evening dress. “Black tie optional” lets you wear a dark suit instead.'],
  [/(what|mean|define|explain).*(capsule|wardrobe basics)/, 'A capsule wardrobe is a small set of clothes that all go together, often around 30 pieces in three or four colors. Fewer clothes, more outfits.'],
  // Colors.
  [/colou?rs? (suit|look good on|for) (me|my)|my colou?rs?\b|\bundertone/, 'Hold a pure white and a cream top under your chin in daylight. If white makes your face brighter, go for cool colors like navy, grey and cobalt. If cream does, go for warm ones like camel, olive and rust. If both work, wear what you like.'],
  [/look (taller|slimmer|thinner)/, 'One color from top to bottom makes the longest line. Add trousers that sit at the waist, a hem that just touches the shoe and a top that isn’t too long.'],
  [/look (expensive|rich|classy|put together|more polished)/, 'Fit first: a cheap shirt that fits beats an expensive one that doesn’t. Then keep to two or three calm colors, steam out the creases, clean your shoes, and leave off anything with a big logo.'],
  [/what size|which size|\bmy size\b/, 'Check the shoulder first: the seam should sit where your shoulder ends. Everything else can be altered, shoulders can’t. If you’re between sizes, go up for knits and coats.'],
];

const PAIRS: Record<string, string> = {
  'black brown': 'Yes. Make it look meant: a rich or light brown like camel or tan, not one so dark it could pass for black.',
  'black navy': 'Yes, black and navy look sharp together. Keep the navy clearly blue, or mix textures like wool and leather, so it doesn’t look like a mismatch.',
  'brown grey': 'Yes. Brown shoes with grey trousers is a classic. Lighter greys and warm browns get along best.',
  'green red': 'Together at full strength they look like Christmas. Olive with burgundy works much better.',
  'pink red': 'Yes, and it looks confident. Keep everything else plain.',
  'blue green': 'Yes, if one is quiet: navy with olive or forest is easy, two bright ones fight.',
  'black white': 'Always. It’s the easiest pair there is.',
};

/** "Does brown go with black?" */
function pairing(q: string): string | undefined {
  if (!/\bgo(es)? (well )?with|\bmatch|\bwear .* with|\btogether\b|\bclash|\bmix/.test(q)) return undefined;
  const two = colorsIn(q);
  if (two.length !== 2) return undefined;
  const known = PAIRS[[...two].sort().join(' ')];
  if (known) return known;
  const hex = (w: string) => PALETTE.find((p) => p.name === familyOf(w)[0])!.hex;
  const h = harmony(hex(two[0]), hex(two[1]));
  const [a, b] = two;
  if (h.kind === 'neutral') return `Yes, ${a} and ${b} go together easily. If it feels flat, mix textures.`;
  if (h.score >= 0.78) return `Yes, ${a} and ${b} work together. Let one lead and keep the other smaller.`;
  return `It’s a bold mix. Pick a muted version of one, keep the rest neutral, and ${a} with ${b} can work.`;
}

/** An answer that doesn't depend on what's in the closet, or nothing. */
export function knowHow(question: string): string | undefined {
  const q = question.toLowerCase().replace(/’/g, "'");
  if (/\bblack\b.*\bwedding/.test(q) && /\b(ok|okay|can|rude|bad|allowed|fine|should)\b/.test(q)) return 'Yes, black is fine at most weddings now. Keep it festive with a good shoe or some color, and check with the couple if their family is traditional.';
  if (/\bwhite\b.*\bwedding/.test(q) && /\b(ok|okay|can|rude|bad|allowed|fine|should)\b/.test(q)) return 'Leave white, cream and anything close to it for the couple, unless the invitation says otherwise. A white shirt under something else is fine.';
  // "My coat is at the cleaners, what should I wear?" is about an outfit.
  if (/\b(should|can|could|do|to) i? ?wear\b(?!.*\b(with|together)\b)|\boutfits?\b/.test(q)) return undefined;
  return FACTS.find(([re]) => re.test(q))?.[1] ?? pairing(q);
}
