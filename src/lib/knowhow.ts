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
  [/\b(?:mustard|ketchup|curry|tomato|salsa|chocolate|ice cream|food|soup|gravy|mayo|syrup|jam)\b.*\b(?:stain|spill|on my|out of)|\b(?:stain|spill|spilled|dropped)\b.*\b(?:mustard|ketchup|curry|tomato|salsa|chocolate|ice cream|food|soup|gravy|mayo|syrup|jam)\b/, 'Scrape off what you can, then rinse with cold water from the back. Rub in dish soap with a little white vinegar, leave it 15 minutes and wash. Mustard and curry fade further if you dry them in the sun.'],
  [/(oil|grease|butter|sauce)\b.*(stain|spill|on my|out of)|(stain|spill|spilled).*(oil|grease|butter|sauce)/, 'Cover it with baking soda or cornstarch for 20 minutes to soak up the oil, brush it off, then rub in dish soap and wash as warm as the label allows.'],
  [/\bblood\b/, 'Cold water only, and soon: hot water sets blood. Soak, rub in a little soap, rinse and repeat. On white cotton, 3% hydrogen peroxide helps with what’s left.'],
  [/\bink\b|\bpen (mark|stain)/, 'Put a paper towel underneath and dab with rubbing alcohol on a cotton pad, moving to a clean spot as it lifts. Rinse and wash. Test a hidden spot first.'],
  [/(sweat|deodorant|armpit|yellowed).*(stain|mark|shirt|tee)|(stain|mark).*(sweat|deodorant|armpit)/, 'Mix baking soda with a little water into a paste, rub it in, leave it 30 minutes, then wash. Skip chlorine bleach: it can turn sweat marks yellower.'],
  [/\bgrass\b.*stain|stain.*\bgrass\b|\bmud\b/, 'Let mud dry and brush it off first. Then work in liquid detergent, leave it 15 minutes and wash. Grass marks respond well to a little white vinegar before the detergent.'],
  [/(makeup|lipstick|foundation).*(stain|on my|out of|off)|(stain|got).*(makeup|lipstick|foundation)/, 'Dab with micellar water or dish soap on a clean cloth, working from the edge in. Rinse with cool water, then wash as usual.'],
  [/\bstain|\bspill/, 'Blot it, rinse with cold water from the back, and dab in a little dish soap. Wash as usual, but don’t tumble dry until it’s gone: heat sets stains.'],
  // What went wrong in the wash.
  [/(jeans|denim|pants|trousers|chinos).*shr[aiu]nk|shr[aiu]nk.*(jeans|denim|pants|trousers|chinos)/, 'Soak them in lukewarm water for 15 minutes, press the water out, and pull gently at the waist and legs while they’re damp. Or put them on damp and wear them for an hour. You can win back a little, not a whole size.'],
  [/(sweater|wool|knit|jumper|cardigan).*shr[aiu]nk|shr[aiu]nk.*(sweater|wool|knit|jumper|cardigan)/, 'Soak it for 30 minutes in lukewarm water with a spoon of hair conditioner. Press out the water, stretch it gently to size on a towel and let it dry flat. It works best on a sweater that only shrank a little.'],
  [/(shirt|tee|top|it|dress|hoodie|clothes).*\bshr[aiu]nk/, 'Soak it for 30 minutes in lukewarm water with a spoon of hair conditioner, press out the water, stretch it gently and dry it flat. Next time: cold wash, no dryer.'],
  [/\b(bled|bleed|ran|turned|dyed)\b.*\b(pink|blue|grey|gray|wash|color)/, 'Don’t dry it. Wash it again right away with detergent and a color catcher sheet, or soak it overnight in cool water with oxygen bleach if the label allows.'],
  [/\b(hole|rip|ripped|tear|torn|button (fell|came|is|popped)|missing button|zipper|broken zip)/, 'A small hole or a lost button is ten minutes with a needle and matching thread. For a zipper, a lining or a knit you love, a tailor usually costs less than replacing it.'],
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
  [/(shoes?|boots?|sneakers?|trainers|loafers|heels)\b.*(smell|odou?r|stink)|(smell|odou?r|stink).*(shoes?|boots?|sneakers?|trainers|loafers|heels)\b/, 'Take out the insoles and laces, put a spoonful of baking soda in each shoe and leave it overnight, then tap it out. Let them rest a day between wears. Never soak leather or suede.'],
  [/\bsmell|\bodou?r|\bstink/, 'Air it overnight first. If it still smells, soak it for 30 minutes in cold water with a cup of white vinegar, then wash as usual.'],
  [/(how|when).*(wash|clean) (my |the )?(clothes|laundry)|laundry (tip|help)/, 'Separate darks from lights, wash cold, turn things inside out, and hang anything you love instead of drying it. Cold water is enough for most clothes and keeps the colors.'],
  [/(store|storing|storage|fold|put away).*(sweater|knit|wool|jumper|cashmere|clothes|coat)|\bmoths?\b/, 'Wash or air it first, since moths go for worn wool. Fold knits instead of hanging them so they don’t stretch, and keep them in a closed bag or box with cedar.'],
  // How to wear it.
  [/\b(roll|cuff|fold|push)\w*( up)?( my| the)?( shirt)? sleeves?|sleeves?.*\broll/, 'Unbutton the cuff, fold it back once to its own width, then once or twice more to just below the elbow. Loose and a little uneven looks better than tight and perfect.'],
  [/\bcuff|\broll (up )?(my |the )?(jeans|pants|trousers)/, 'One or two narrow turns, about an inch each, ending just above the ankle bone. Slim jeans take a thin cuff, straight jeans can take a wider one. Show a little ankle or a clean sock, not a stack of fabric.'],
  [/\btuck/, 'Tuck shirts in with trousers and for anything smart. With jeans, a tee looks good tucked in just at the front. Leave anything with a straight, short hem out.'],
  [/(brown|black) (shoes|belt).*(brown|black) (belt|shoes)|match.*(belt|shoes).*(belt|shoes)/, 'Match your belt to your shoes when you’re dressed up: brown with brown, black with black. With jeans and sneakers nobody is checking.'],
  [/denim (on|with) denim|double denim|jean jacket.*jeans|denim jacket.*(with|and) (my )?jeans/, 'Yes, as long as the two blues are clearly different, like a light jacket with dark jeans. A plain tee between them keeps it calm.'],
  [/(sneakers|trainers).*\bsuit\b|\bsuit\b.*(sneakers|trainers)/, 'Yes, if they’re plain, clean leather ones, and the trousers end right at the shoe. Keep it for relaxed offices, dinners and parties. For an interview, a funeral or a formal wedding, wear leather shoes.'],
  [/socks.*(loafers|sandals)|(loafers|sandals).*socks/, 'No-show socks with loafers in warm weather, fine dark or ribbed socks when it’s cold. Socks with sandals only work if they look like you meant it: thick, plain and clean.'],
  [/\btie a tie\b|\btie (my|the|a) (tie|necktie)|\btie knot/, 'Wide end on the right, a foot lower. Cross it over the narrow end, wrap it behind, bring it across the front again, up through the neck loop from behind, then down through the front loop. Slide it up. The tip should touch your belt.'],
  [/\bsocks?\b.*\b(match|color|colour|wear|with|show)|(match|which|what).*\bsocks?\b/, 'Match socks to your trousers, not your shoes, and the leg looks longer. With sneakers, plain white or grey is always right. Bright ones are fun when everything else is quiet.'],
  [/\bbelt\b.*(sneakers|trainers)|(sneakers|trainers).*\bbelt\b|\b(do i need|should i wear) (?:.*\b)?belt\b/, 'Only if your trousers need one or your top is tucked in. With sneakers, a plain canvas or matte leather belt works. If the top covers it, skip it.'],
  [/\b(?:always|so) (?:cold|freezing)\b(?! (?:out|outside))|\bcold all the time\b|\bget cold (?:easily|fast)\b/, 'Thin layers beat one thick one: a fitted wool or thermal top, a knit, then a coat. Keep your neck, wrists and ankles covered, and wear wool socks. Cotton next to the skin holds sweat and makes you colder.'],
  [/\bnothing fits\b|\bclothes don'?t fit\b|\bnone of my (?:clothes|stuff) fits?\b/, 'Clothes should fit you, not the other way around. Put what doesn’t fit out of sight, and start with two pairs of trousers that feel good today. A tailor can take most things in, and let some out.'],
  [/\bmy best colou?rs?\b|\bcolou?rs? (?:suits?|looks? (?:good|best) on|flatters?) me\b|\bcolou?rs? for my (?:skin|hair|eyes)\b|\bskin tone\b/, 'Hold a piece under your chin in daylight. If your face looks brighter, it’s your color; if you look tired, wear it further down. If gold jewelry suits you, try cream, camel, olive and rust. If silver does, try white, navy, grey and berry.'],
  [/\b(?:sweatpants|joggers|leggings|flip ?flops|crocs|a hoodie)\b.*\b(?:ok|okay|fine|alright)\b.*\b(?:date|interview|wedding|work|church|funeral|dinner|office)\b/, 'I’d leave them at home for that. If comfort matters, wear soft trousers or dark jeans with a knit: just as easy, and it looks like you tried.'],
  [/\b(?:pack|fold|carry) (?:a |my |the )?(?:suit|blazer)\b/, 'Turn the jacket inside out, push one shoulder into the other, fold it once down the middle and lay it on top of everything else. Roll the trousers. Hang both in the bathroom while you shower when you arrive.'],
  // Shape and size.
  [/\bi'?m (kinda |pretty |really |very |so )?(short|petite)\b|\b(?:my|have) (?:legs are |torso is )?(?:really |very |so )?(?:short|long) ?(?:legs|torso)?\b(?<=short legs|long torso|legs are short|torso is long|legs are really short|legs are so short|legs are very short)|\b(short|petite) (guy|girl|man|woman|people|person|men|women)\b/, 'Keep the line long: one color from waist to shoe, trousers at your natural waist, a hem that just touches the shoe. Shorter jackets and tucked tops help. Skip big cuffs and very long coats.'],
  [/\bi'?m (kinda |pretty |really |very |so |too )?(skinny|thin|slim)\b|\bi'?m .*\b(and|but) (skinny|thin|slim)\b|\b(skinny|thin) (guy|girl|man|woman)\b/, 'Layers and texture add shape: a tee under an overshirt, thick knits, corduroy, denim. Choose straight legs over skinny ones, and keep tops close to the shoulders, not baggy everywhere.'],
  [/\bi'?m (kinda |pretty |really |very |so |too )?(tall)\b|\btall (guy|girl|man|woman)\b/, 'Break up the line: different colors on top and bottom, a belt, layers that end at different points. Make sure sleeves reach the wrist and trousers reach the shoe. Long coats look great on you.'],
  [/\b(?:big|broad|wide) shoulders\b|\bshoulders are (?:too |so |really )?(?:big|broad|wide)\b/, 'Keep the top plain and dark and let the bottom half do more: straight or wide trousers, a V-neck, raglan sleeves. Skip shoulder pads, boat necks and stripes across the chest.'],
  [/\bi (?:always )?sweat\b|\bsweat a lot\b|\bsweaty\b/, 'White, black and navy hide it best; light grey and pale blue show everything. Choose cotton, linen or thin wool with room under the arms, and wear a thin undershirt beneath a shirt. Skip polyester.'],
  [/\bi'?m (?:so |really |too |kinda |a bit )?(?:fat|big|chubby|heavy|overweight|curvy|plus size)\b(?! (?:in|on|fan|into))|\b(plus size|curvy|big belly|hide (my )?(belly|stomach|tummy)|belly|love handles)\b/, 'Wear your real size: tight pulls and loose hides nothing. An open layer over a plain top, a firm fabric and trousers at the waist do the most. Then wear the color you love.'],
  [/(jeans|pants|trousers|sleeves|dress|skirt)\b.*\btoo long\b/, 'A tailor can shorten that for the price of a lunch. Bring the shoes you’ll wear with it. Until then, one clean cuff does the job.'],
  [/(jeans|pants|trousers)\b.*\btoo short\b/, 'Make it look meant: a bare ankle or a good sock with low sneakers or loafers. With boots, the gap disappears. Some hems can also be let down an inch.'],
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
  [/\b(?:how (?:do|can|should) (?:i|you)|how to|tips for) (?:\w+ )?layer/, 'Thin to thick: a tee or fine shirt, then a knit or overshirt, then a coat. Each layer should close without pulling, and the one underneath can show an inch at the neck or hem. Keep two of the three plain.'],
  [/\b(?:feet|foot|heels?|shoes?)\b.*\b(?:hurts?|hurting|killing|sore)\b.*\b(?:but|and)\b.*\b(?:nice|dressy|smart|formal|good|stand|dance|walk)\b|\bcomfortable\b.*\bdress shoes\b/, 'Loafers or pointed flats look as sharp as heels or lace-ups and forgive a lot more. If it has to be heels, a block heel under two inches. Add a thin gel insole, and carry a soft pair for the way home.'],
  [/\b(?:wear|have|got)\b.*\buniform\b(?!.*\b(?:after|before|weekend|date|dinner)\b)|\buniform\b.*\b(?:every ?day|at work|for work|to work)\b/, 'Then the small things are yours: good shoes if the rules allow, clean socks, a watch and a coat you love on the way there. Keep one easy outfit ready for after, so you’re out of it in a minute.'],
  [/\b(?:nothing|no|out of|don'?t have any) clean\b(?: clothes| outfits?)?|\ball my (?:clothes|stuff) (?:is|are) (?:dirty|in the (?:wash|laundry))\b/, 'Jeans, knits and jackets can go another day: hang them up by an open window for an hour. Put a fresh tee or shirt underneath, since that’s the part that shows wear. Washing just that one piece in the sink tonight gets you to tomorrow.'],
  [/\b(?:girl ?friend|boy ?friend|wife|husband|partner|mom|mum|dad|friends?|sister|brother|kids?|daughter|son)\b.*\b(?:hates?|doesn'?t like|don'?t like|dislikes?|makes? fun of|laughs? at)\b.*\b(?:my|what i)\b/, 'If you feel good in it, keep it. Ask what bothers them, though: it’s often the fit or how worn it is, not the piece. A cleaner version in the same shape usually ends the argument.'],
  [/\b(?:shoes?|heels?|boots?|loafers|feet)\b.*\b(?:hurts?|hurting|kills?|killing|blisters?|rub(?:s|bing)?|too tight|pinch\w*)\b|\bbreak(?:ing)? in\b|\bblisters?\b/, 'Wear them at home for an hour a day with thick socks. For leather, a cobbler can stretch them cheaply. Put a blister plaster on before it rubs, not after, and a gel pad under the ball of the foot helps with heels.'],
  [/\blint\b|\b(?:cat|dog|pet) hair\b|\bfuzz/, 'A lint roller, or tape wrapped around your hand. Ten minutes in the dryer on no heat before washing takes most of it off. Wash dark clothes apart from towels.'],
  [/\bstatic\b|\bclings?\b/, 'Run a metal hanger down the inside, or put a little lotion on your legs. In the wash, skip the dryer for synthetics or take them out slightly damp.'],
  [/\bskinny jeans\b.*\b(?:out|dead|over|still|in style|ok|okay|cool)\b|\b(?:is|are)\b.*\bskinny jeans\b/, 'Straight and wide cuts have taken over, but skinny jeans still work with something loose or long on top and boots. If you feel good in them, keep them.'],
  [/\bhow many (?:clothes|pieces|outfits) (?:do|should) (?:i|you|a person|people)\b.*\bneed|\bhow many (?:clothes|pieces) should i (?:have|own)\b|\bhow many (?:clothes|pieces) (?:is|are) (?:enough|too many)\b/, 'Around 30 pieces, shoes and coats included, covers most lives if they go together. Fewer that match beat more that don’t.'],
  [/\bbroke(?:n)? my (?:foot|leg|ankle|toe)\b|\b(?:cast|boot|crutches)\b.*\b(?:foot|leg|ankle)\b|\bcrutches\b/, 'Wide legs that go over a cast without a fight: loose trousers, joggers or a skirt. One flat, grippy shoe about as high as the boot, and a bag you can wear across your body.'],
  [/\bsee.?through\b/, 'Something close to your own skin color, not white: white shows through white. Keep it plain and close-fitting, with a low neckline if you leave the top button open.'],
  [/\b(?:how (?:do|can|should|to)|ways to) .*\bblazer\b.*\bcasual|\bcasual.*\bblazer\b/, 'Put it over something relaxed: a plain tee, straight jeans and clean sneakers. Leave it unbuttoned and push the sleeves up a little. Skip the matching trousers.'],
  [/colou?rs? (suits?|looks? (good|best) on|for) (me|my)|my colou?rs?\b|\bundertone/, 'Hold a pure white and a cream top under your chin in daylight. If white makes your face brighter, go for cool colors like navy, grey and cobalt. If cream does, go for warm ones like camel, olive and rust. If both work, wear what you like.'],
  [/what colou?rs? (?:look|go|work|fit|match)\w*(?: \w+)? together|colou?r (combo|combination|pairing)s?|(?:good|best|nice) colou?r (?:combos|combinations|pairings)|match colou?rs/, 'Start with a neutral like navy, grey, white, camel or black, then add one color. Easy pairs: navy and camel, grey and pink, olive and cream, denim blue and rust, burgundy and grey. Stop at three colors.'],
  [/what (?:do|can|should) i do with (?:my )?old clothes|recycl\w* (?:my )?(?:old )?clothes|where (?:do|can|should) i (?:donate|sell)/, 'Good pieces: sell them on a resale app or give them to a friend. Wearable ones: a charity shop or shelter. Worn out: a textile recycling bin, or cut them into cleaning cloths.'],
  [/look (taller|slimmer|thinner)/, 'One color from top to bottom makes the longest line. Add trousers that sit at the waist, a hem that just touches the shoe and a top that isn’t too long.'],
  [/look (expensive|rich|classy|put together|more polished)/, 'Fit first: a cheap shirt that fits beats an expensive one that doesn’t. Then keep to two or three calm colors, steam out the creases, clean your shoes, and leave off anything with a big logo.'],
  [/what size|which size|\bmy size\b/, 'Check the shoulder first: the seam should sit where your shoulder ends. Everything else can be altered, shoulders can’t. For a real number, measure your chest and waist and use the store’s size chart. If you’re between sizes, go up for knits and coats.'],
];

const PAIRS: Record<string, string> = {
  'black brown': 'Yes. Make it look meant: a rich or light brown like camel or tan, not one so dark it could pass for black.',
  'black navy': 'Yes, black and navy look sharp together. Keep the navy clearly blue, or mix textures like wool and leather, so it doesn’t look like a mismatch.',
  'brown grey': 'Yes. Brown shoes with grey trousers is a classic. Lighter greys and warm browns get along best.',
  'green red': 'Together at full strength they look like Christmas. Olive with burgundy works much better.',
  'pink red': 'Yes, and it looks confident. Keep everything else plain.',
  'blue green': 'Yes, if one is quiet: navy with olive or forest is easy, two bright ones fight.',
  'brown olive': 'Yes, they’re made for each other: both come from the woods. White or cream keeps it fresh.',
  'burgundy olive': 'Yes, rich and quiet at once. Keep the rest cream, navy or denim.',
  'beige khaki': 'Yes, if you can see the difference. Too close and it looks like a missed match, so change the texture or go darker with one.',
  'black white': 'Always. It’s the easiest pair there is.',
};

/** "Does brown go with black?" */
function pairing(q: string): string | undefined {
  if (!/\bgo(es)? (well )?with|\bmatch|\bwear .* with|^(?!.*\b(?:what|which|wear|how|find|show)\b)(?:an? |my )?[a-z]+ [a-z ]+ with |\btogether\b|\bclash|\bmix|^(?:is|are) .*\b(?:ok(?:ay)?|fine|allowed|good|bad|weird|a no)\b|^(?:can|should|could) (?:i|you|we) (?:wear|do) /.test(q)) return undefined;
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

/** Asked with "wear" in it, but about something no closet here holds: underwear, jewelry, hair. */
const BESIDE: [RegExp, string][] = [
  [/\b(?:dark|deep|brown|black|olive|tan) skin\b/, 'Clear, rich colors look wonderful: white, cobalt, emerald, burgundy, mustard. On olive or tan skin, warm shades like rust, camel and cream do especially well. Only go careful with browns close to your own tone near the face.'],
  [/\b(?:pale|fair|light) skin\b|\bi'?m (?:so |very |really |super )?pale\b/, 'Colors with some depth keep you from looking washed out: navy, burgundy, forest green, charcoal. Pastels and beige are fine lower down, further from the face.'],
  [/\b(?:blonde?|brown|black|red|ginger|gr[ea]y|white|silver) hair\b(?! ?dye)|\b(?:blue|green|brown|hazel|gr[ea]y) eyes\b|\b(?:blonde?|redhead|brunette)\b/, 'Repeat your eye color near your face and it stands out. Red hair loves green and navy, blonde hair loves blue and soft pink, dark hair carries strong colors, and grey hair looks sharp with charcoal and white.'],
  [/\b(?:find|discover|figure out|build|define|develop|change|get) (?:my|a|your|some)(?: own| personal)? (?:style|look|aesthetic)\b/, 'Start with what you already reach for. Save five outfits you felt good in and look for what repeats: a color, a cut, a kind of shoe. Buy more of that and less of everything else. Ask me “what’s my style” and I’ll say what your closet leans to.'],
  [/\b(?:more |look |dress )(?:masculine|manly|butch)\b/, 'Straight lines and structure: a boxy tee or overshirt, straight trousers, sturdy boots, and darker, plainer colors. Let the shoulder seam sit right on the shoulder.'],
  [/\b(?:more |look |dress )(?:feminine|girly|womanly)\b/, 'Soft fabrics and a defined waist: a tucked blouse, a midi skirt or a belted dress, finer shoes, and one small piece of jewelry. Softer colors help, but shape does more.'],
  [/\bandrogynous\b|\bgender ?neutral\b/, 'Straight, slightly loose cuts in plain colors: a crisp shirt, pleated trousers, a boxy jacket and simple sneakers or loafers. Skip anything that pulls in at the waist.'],
  [/\b(?:wash|clean|iron|care for)\b.*\b(?:hijabs?|head ?scar(?:f|ves)|shawls?)\b/, 'Cool water and a little mild soap by hand, or a mesh bag on the delicate cycle. Don’t wring it; roll it in a towel and dry it flat or over a rail. Iron chiffon on low through a thin cloth, and give jersey a day hanging instead.'],
  [/\b(?:tie|wrap|wear|pin|style)\b.*\b(?:a|my|the) (?:hijab|head ?scarf)\b|\b(?:hijab|head ?scarf)\b.*\b(?:slips?|slipping|falls?|falling|stay|slides?|sliding)\b/, 'Start with a cotton underscarf so nothing slips. Lay the scarf with one side longer, pin it under the chin, then take the long side over your head or shoulder and pin it once. Chiffon needs the underscarf most; jersey often holds without a pin.'],
  [/\bbald\b/, 'A beanie, a flat cap or a structured cap all look right without hair. Get your size, not one-size, so it doesn’t slide, and keep a strong collar or beard line to frame your face.'],
  [/\bi wear glasses\b|\bmy glasses\b.*\b(?:match|go)\b/, 'Treat the frames like a belt: match them to your watch or jewelry metal, or to one dark color in the outfit. With bold frames, keep earrings and collars simple.'],
  [/\b(?:can|should|do) (?:men|guys|boys|a man|a guy) wear (?:pink|purple|jewelry|necklaces|rings|earrings|skirts|heels|florals?|flowers)\b/, 'Of course. Start with one piece in a soft shade or a simple shape, and keep the rest plain. If you like it, that’s the only rule.'],
  [/\btie\b.*\b(?:needed|required|necessary)\b|\bneed(?:ed)? (?:a )?tie\b/, 'For a formal wedding, a traditional interview, a funeral or anything black tie, yes. Almost everywhere else, a good shirt with the top button open looks just as right.'],
  [/\bhow much (?:should|do|would) (?:i|you|people) (?:spend|pay)\b|\bworth (?:spending|paying|the money|it to buy)\b/, 'Think in wears. A $200 coat worn 100 times costs $2 a day; a $30 top worn twice costs $15. Spend on coats, shoes and what you wear weekly, and save on trends and basics like tees.'],
  [/\b(?:jeans|pants|trousers)\b.*\b(?:big|thick|large|muscular|wide) (?:thighs|legs|hips|butt|calves)\b|\b(?:big|thick|large|muscular|wide) (?:thighs|legs|hips|calves)\b/, 'Look for “athletic taper” or a straight leg with a higher waist and a little stretch. Buy them to fit your thighs and have the waist taken in. Dark, plain denim is the easiest to wear.'],
  [/\b(?:ok|okay|fine|weird|bad|normal) to (?:repeat|re-?wear)\b|\b(?:repeat|re-?wear)(?:ing)? (?:the same )?(?:outfits?|clothes)\b|\bsame (?:outfit|clothes) (?:twice|two days|every day|again)\b/, 'Yes. Nobody keeps track, and a good outfit deserves a second day. Change one thing, like the shoes or the layer, and it reads as new.'],
  [/\bhoodie under (?:a |my |the )?(?:blazer|coat|jacket)\b/, 'Yes, if the hoodie is thin and plain and the layer on top has room. Keep it to two calm colors, leave the hood flat outside the collar, and wear clean sneakers.'],
  [/\b(?:how|what|when)\b.*\b(?:clothes|shirts?|jeans|pants|trousers|jackets?|blazers?|coats?|dress(?:es)?|something|it|they|this|things?)\b.*\b(?:fits?|supposed to fit)\b(?! (?:in|into)\b)/, 'Shoulder seams sit at the edge of your shoulders, sleeves end at the wrist bone, and you can pinch an inch of cloth at the sides. Trousers stay up without a belt and just touch the shoe. If it pulls into an X when buttoned, go up a size.'],
  [/\bhow long\b.*\b(?:sneakers|shoes|boots|trainers|clothes|jeans|shirts?|tees?|t-?shirts?)\b.*\blast\b/, 'Everyday sneakers last about a year, good leather shoes ten or more if you resole them, jeans three to five years and tees one or two. Resting shoes for a day between wears almost doubles their life.'],
  [/\b(?:tie|wear|fold|wrap) (?:a |my |the )?(?:scarf|scarves)\b/, 'Fold it in half, put it behind your neck and pull both ends through the loop. That’s the warm one. For something easier, drape it and let both ends hang inside an open coat.'],
  [/\b(?:do|should) i (?:need|have to|wear) (?:to wear )?(?:a )?tie\b/, 'For a traditional interview, a formal wedding or anything black tie, yes. Almost everywhere else, a good shirt with the top button open looks just as right. If you’re not sure, bring one in your pocket.'],
  [/\btie (?:a |my |the )?(?:neck ?)?(?:tie|bow ?tie)\b/, 'Wide end over narrow, around the back, across the front, up through the neck loop and down through the front knot. The tip should just touch your belt.'],
  [/\b(?:arm|wrist|hand|shoulder|elbow)\b.*\b(?:cast|sling)\b|\b(?:cast|sling)\b.*\b(?:arm|wrist|hand|shoulder|elbow)\b|\bbroke(?:n)? (?:my )?(?:arm|wrist|hand|shoulder|elbow)\b/, 'Go for things that open at the front and have wide sleeves: a loose shirt, a zip hoodie, a coat worn over the shoulder. Put the hurt arm in first and take it out last. Elastic waists and slip-on shoes save a lot of trouble.'],
  [/\bhow many (?:pairs of )?(?:shoes|sneakers|coats|jackets|jeans|bags)\b.*\b(?:should|need|enough)\b/, 'Fewer than you’d think. Shoes: clean sneakers, one smart pair, one for bad weather. Jackets: a light one, a warm one, a smart one. Two or three pairs of trousers you love beat ten you don’t.'],
  [/\bblazers?\b.*\b(?:suit|sport) ?(?:jackets?|coats?)\b|\b(?:suit|sport) ?(?:jackets?|coats?)\b.*\bblazers?\b/, 'A suit jacket was cut from the same cloth as its trousers, so on its own it looks like half a suit. A blazer is made to stand alone: thicker cloth, softer shoulders, often different buttons. Wear the blazer with jeans or chinos, and keep the suit together.'],
  [/\bon (?:camera|video|tv)\b/, 'Solid colors close to your face, in blue, green, burgundy or cream. Skip thin stripes and tiny checks, which shimmer on camera, and pure white or black, which are hard to light. Only the top half matters, so put the effort there.'],
  [/\btoo (?:short|low|tight|sheer|revealing|see.?through)\b.*\b(?:work|office|church|school|interview|mosque)\b/, 'Sit down in front of a mirror. If you’d want to tug at it, it’s too much for there. Tights, a longer layer or a plain top underneath usually save it.'],
  [/\bbras?\b/, 'For a low or open back: a stick-on bra, or cups sewn in by a tailor. For thin straps: strapless or clear straps. Under anything thin or white, pick one close to your own skin color.'],
  [/\b(?:tights|stockings|pantyhose)\b/, 'Black tights go with black shoes and make legs one long line. Sheer looks dressier, thick looks cozier with knits and boots. Skip them with sandals and open toes.'],
  [/\b(?:mix|mixing|combine)\b.*\b(?:gold|silver|metals?)\b|\bgold (?:and|with) silver\b/, 'Yes. Wear at least two pieces of each so it looks meant, or one piece that has both.'],
  [/\bunder (?:a |my |the )?(?:sweater|jumper|knit|crewneck|hoodie|cardigan)\b/, 'A plain tee if the sweater is soft, a thin long-sleeve one if it itches. With a V-neck or a cardigan, a collared shirt looks good; tuck the collar tips in under a crewneck. Leave only a finger of it showing at the hem, or none.'],
  [/\b(?:like|as) (?:a |an )?(?:grown[- ]?up|adult|man|woman)\b|\blook (?:more )?(?:mature|grown[- ]?up|older|my age)\b/, 'Clothes that fit, in plain, darker colors, with no big logos. Swap the hoodie for a knit, the ripped jeans for dark ones and running shoes for leather. Keep all of it clean and creased only where it should be.'],
  [/\b(?:umrah?|hajj|ihram)\b/, 'In ihram, men wear two plain white unsewn cloths and sandals that leave the ankle bone bare. Women wear ordinary loose clothes that cover, without a face veil or gloves. Pack light cotton and very comfortable shoes for the rest, and check the details with your group.'],
  [/\bp[ay]jama (?:day|party)\b/, 'A matching set looks like you meant it. Otherwise soft trousers, a plain tee and a big cardigan, with clean sneakers instead of slippers if you’re going outside.'],
  [/\btwin(?:ning)? day\b/, 'Pick what you both already own: a white tee, blue jeans and white sneakers is the easiest pair. One matching extra, like a cap or the same color socks, does the rest.'],
  [/\b(?:tailor(?:ing|ed)?|alterations?|hemm?ing)\b.*\bworth\b|\bworth\b.*\b(?:tailor(?:ing|ed)?|alterations?|hemm?ing)\b/, 'Almost always, for things you already like. A hem or a taken-in waist costs little and makes a cheap piece look expensive. Shoulders are the exception: if those don’t fit, leave it.'],
  [/\blip ?(?:stick|gloss|color|colour)\b/, 'With neutrals, anything goes, and red is the classic. With a loud color, go soft: a pink or brown close to your own lips. Match the mood, not the dress.'],
  [/\b(?:heels|flats|loafers|sneakers|suede|dress shoes)\b.*\b(?:in|on|through) (?:the )?(?:snow|ice|slush)\b/, 'Not for the walk. Go there in boots with a grippy sole and change at the door. Salt marks leather and suede, so wipe shoes down with a damp cloth the same night.'],
  [/\bgold or silver\b|^(?:gold|silver)$/, 'Warm colors like camel, brown, olive and cream like gold. Grey, navy, black and bright blue like silver. If your skin looks better next to one, let that decide.'],
  [/\b(?:jewel(?:le)?ry|necklaces?|earrings?|bracelets?|rings)\b/, 'One thing to look at is enough: big earrings or a big necklace, not both. V-necks like a pendant, crew necks a longer chain, high necks just earrings.'],
  [/\bhair\b.*\b(?:up|down)\b/, 'Up with a high neck, a scarf or big earrings, so they show. Down with an open neckline or thin straps.'],
  [/\bnails?\b/, 'Red, a soft pink or a clear coat goes with everything you own. For something quieter, match your shoes or bag.'],
  [/\b(?:flats|loafers|dress sandals)\b.*\bwedding\b/, 'Yes. Flats are fine at a wedding if they look dressy: pointed, satin, metallic or smooth leather. Keep a pair in your bag anyway if you start in heels.'],
];

/** What to put next to one color: the easy ones first, then one that wakes it up. */
const WITH: Record<string, [string, string]> = {
  black: ['white, grey, camel and denim', 'red or emerald'], white: ['anything, best with navy, denim, tan and olive', 'a bright shoe'], cream: ['camel, brown, navy and olive', 'burgundy'], beige: ['white, navy, brown and black', 'sage or burgundy'],
  tan: ['white, navy, denim and olive', 'burgundy'], camel: ['black, cream, grey and denim', 'burgundy or forest green'], brown: ['cream, navy, denim and olive', 'sky blue'], grey: ['white, navy, black and denim', 'burgundy or pink'],
  blue: ['white, grey, tan and brown', 'rust or mustard'], navy: ['white, cream, camel and grey', 'burgundy or mustard'], denim: ['white, grey, brown and black', 'red'], green: ['cream, tan, navy and brown', 'pink'], olive: ['white, cream, navy, tan and black', 'burgundy or rust'],
  teal: ['cream, grey, navy and tan', 'rust'], red: ['navy, white, grey, black and denim', 'camel or pink'], burgundy: ['navy, grey, camel and cream', 'pink or forest green'], pink: ['grey, white, navy and denim', 'red or olive'],
  purple: ['grey, black, cream and navy', 'mustard'], lavender: ['white, grey, navy and light denim', 'sage'], yellow: ['navy, white, grey and denim', 'olive'], orange: ['navy, cream, brown and denim', 'teal'],
  mustard: ['navy, grey, white and denim', 'burgundy or olive'], rust: ['cream, navy, denim and brown', 'teal'], terracotta: ['cream, white, denim and brown', 'olive'], khaki: ['white, navy, black and brown', 'burgundy'],
  sage: ['white, cream, grey and tan', 'pink'], emerald: ['black, navy, cream and camel', 'pink'], cobalt: ['white, grey, black and tan', 'orange'], charcoal: ['white, light blue, black and brown', 'burgundy'], maroon: ['navy, grey, camel and cream', 'pink or forest green'],
};
export function colorsWith(question: string): { color: string; say: string } | undefined {
  const color = /\b(?:what|which) (?:other )?(?:colou?rs? )?(?:go(?:es)?|works?|looks? good|pairs?|match(?:es)?|should i wear|do i wear|can i wear) (?:best |well )?with (?:the colou?r )?([a-z]+)[\s?.!]*$/.exec(question.toLowerCase().replace(/\bgray\b/g, 'grey'))?.[1];
  const pair = color && WITH[color];
  return pair ? { color, say: `${color.charAt(0).toUpperCase()}${color.slice(1)} goes with ${pair[0]}. For more life, add ${pair[1]}.` } : undefined;
}

/** An answer that doesn't depend on what's in the closet, or nothing. */
export function knowHow(question: string): string | undefined {
  const q = question.toLowerCase().replace(/’/g, "'");
  if (/\bblack\b.*\bwedding/.test(q) && /\b(ok|okay|can|rude|bad|allowed|fine|should)\b/.test(q)) return 'Yes, black is fine at most weddings now. Keep it festive with a good shoe or some color, and check with the couple if their family is traditional.';
  if (/\bwhite\b.*\bwedding/.test(q) && /\b(ok|okay|can|rude|bad|allowed|fine|should)\b/.test(q)) return 'Leave white, cream and anything close to it for the couple, unless the invitation says otherwise. A white shirt under something else is fine.';
  if (/\bunder\b.*\b(white|sheer|see.?through|thin) (shirt|tee|t-?shirt|blouse|top|dress)/.test(q)) return 'Something close to your own skin color, not white: white shows through white. Keep it plain and close-fitting, with a low neckline if you leave the top button open.';
  if (/\bwhite\b.*\blabor day/.test(q)) return 'Yes. That rule is long gone. In fall and winter, go for thicker white: a wool sweater, heavy cotton or white jeans with boots.';
  if (/\bwear\b [a-z ]+\b(and|with)\b/.test(q) && !/\b(what|which)\b/.test(q) && colorsIn(q).length === 2 && !/\b(shirt|tee|jeans|pants|trousers|shoes|boots|jacket|coat|dress|skirt|sweater|belt)\b/.test(q)) return pairing(`${q} together`);
  const beside = BESIDE.find(([re]) => re.test(q))?.[1];
  if (beside) return beside;
  // "My coat is at the cleaners, what should I wear?" is about an outfit.
  if (/\b(should|can|could|do|to) i? ?wear\b(?!.*\b(with|together|belt)\b)|\boutfits?\b/.test(q) && !/\bi'?m .*\b(short|petite|skinny|thin|slim|tall|fat|big|chubby|heavy|overweight|curvy|plus size)\b/.test(q)) return undefined;
  return FACTS.find(([re]) => re.test(q))?.[1] ?? pairing(q);
}
