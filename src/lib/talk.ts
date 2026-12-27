import { priceValue } from './money';
import type { Item } from '../types';
import { WORDS } from './words';
import { PALETTE } from './colors';

/** Follow-ups that only make sense after the question before them: "and my sweater?", "in grey", "cheaper ones". */

/** What the answer before showed. */
export interface Had {
  outfits: boolean;
  picks: boolean;
  /** They were packing for a trip. */
  trip?: boolean;
  /** The lowest price among the pieces shown. */
  low?: number;
}

export interface Said {
  role: 'user' | 'assistant';
  content: string;
  outfits?: { itemIds: string[] }[];
  picks?: { itemId: string }[];
  actions?: { type: string; to?: string }[];
}

const SHADES = [...new Set([...PALETTE.map((p) => p.name.toLowerCase()), 'blue', 'green', 'purple', 'yellow', 'orange', 'gray'])].sort((a, b) => b.length - a.length);
const SHADE = new RegExp(`\\b(${SHADES.join('|')})\\b`);
const kindOf = (s: string) => {
  for (const [re] of WORDS) {
    const m = re.exec(s);
    if (m) return m;
  }
  return undefined;
};
const FILLER = /\b(my|the|a|an|some|one|ones|it|them|those|instead|ones?|please|then)\b/g;

const worth = (i?: Item) => (i && priceValue(i)) ?? Infinity;

/** Thumbs are fast. The usual slips and shorthand, set right before anything is read. */
const SLIPS: [RegExp, string][] = [
  [/\b(?:waht|wht|whta|wat|wut)\b/gi, 'what'],
  [/\b(?:shud|shuld|shoud|sould|shoudl|shld)\b/gi, 'should'],
  [/\b(?:waer|wera|weear|wer)\b/gi, 'wear'],
  [/\b(?:outift|outfti|oufit|outfir|outfut|otufit|outfitt|ootd|ootn|ootf)\b/gi, 'outfit'],
  [/\b(?:drip|swag)\b/gi, 'outfit'],
  [/\bwerk\b/gi, 'work'],
  [/\b([a-z]+) (?:from )?head[- ]to[- ]toe\b/gi, 'all $1'],
  // Temperatures, however they come: "15c", "50 fahrenheit", "in the low 40s".
  [/(?<![\w$.-]|size )(-?\d{1,3}) ?(?:degrees? |° ?)?(?:c|celsius|centigrade)\b(?!')/gi, '$1 degrees c'],
  [/(?<![\w$.-]|size )(-?\d{1,3}) ?(?:degrees? |° ?)?(?:f|fahrenheit)\b(?!')/gi, '$1 degrees f'],
  [/\b(?:minus|negative) (\d{1,2})\b/gi, '-$1 degrees'],
  [/\bzero degrees\b/gi, '0 degrees'],
  [/\b(?:in the |the )?(?:low|lower) ([3-9])0'?s\b/gi, '$12 degrees f'],
  [/\b(?:in the |the )?(?:high|upper) ([3-9])0'?s\b/gi, '$18 degrees f'],
  [/\b(?:in the |the )?mid(?:dle)?[- ]?([3-9])0'?s\b|\b(?:it'?s|it'?ll be|will be|temps?(?: are)?) in the ([3-9])0'?s\b/gi, '$1$25 degrees f'],
  [/\b(?:smth|sth|sumthing|somthing|somehting)\b/gi, 'something'],
  [/\br\b(?= (?:u|you|these|they|my)\b)|(?<=\b(?:what|how|who|where) )r\b/gi, 'are'],
  [/\bu\b/gi, 'you'],
  [/\b(?:2day|tday|todya|toady)\b/gi, 'today'],
  [/\b(?:tmrw|tmr|tmw|2moro|tomorow|tommorow|tommorrow|tomorro|tomorrrow)\b/gi, 'tomorrow'],
  [/\b(?:2nite|tonite|tonigth|2night)\b/gi, 'tonight'],
  [/\b(?:jaket|jackt|jakcet)\b/gi, 'jacket'],
  [/\b(?:sweter|sweather|swaeter)\b/gi, 'sweater'],
  [/\b(?:shose|sheos|shoos)\b/gi, 'shoes'],
  [/\b(?:snekers|sneekers|snikers)\b/gi, 'sneakers'],
  [/\b(?:intervew|inteview|interveiw|intervie)\b/gi, 'interview'],
  [/\b(?:weding|weddding|wedd)\b/gi, 'wedding'],
  [/\b(?:birtday|bday|b-day|birhtday)\b/gi, 'birthday'],
  [/\b(?:pls|plz|plss)\b/gi, 'please'],
  [/\b(?:resturant|restaraunt|restraunt|restauraunt)\b/gi, 'restaurant'],
  [/\b(?:skool|scool)\b/gi, 'school'],
  // Other ways to ask something it already answers.
  [/^(?:please )?(?:help me (?:to )?|can you )?(?:pick|choose|decide) between (?:my |the )?(.+?) (?:and|or) (?:my |the )?(.+)$/i, '$1 or $2'],
  [/^(?:just )?(?:show|give) me ([2-6]|two|three|four|five|six)(?: more)?(?: please)?[.!?]*$/i, 'show me $1 outfits'],
  [/\blittle black dress\b|\blbd\b/gi, 'black dress'],
  [/^(?:what|which) (bag|belt|hat|scarf|watch|necklace|tie) (?:goes|should i wear|would go|do i wear|works?|to wear) (?:with )?(?:this|it|that)(?: outfit| look)?[?.! ]*$/i, 'and a $1'],
  [/\bis my outfit too\b/gi, 'is my look too'],
  [/^(?:i want |give me |show me |maybe )?something with (?:some |a bit of |a little )?(black|white|cream|beige|tan|camel|brown|grey|gray|navy|blue|green|olive|sage|teal|red|burgundy|pink|purple|yellow|orange|rust)(?: in it)?[?.! ]*$/i, 'something $1'],
  [/^(?:can you |could you |please )*(?:make|do) (?:it|this|that|them) (?:in |more )?(black|white|cream|beige|tan|camel|brown|grey|gray|navy|blue|green|olive|sage|teal|red|burgundy|pink|purple|yellow|orange|rust)[?.! ]*$/i, 'something $1'],
  [/^only (?!in\b|the\b|one\b|my\b)([a-z]+)[.! ]*$/i, 'with $1'],
  [/^(?:please )?plan (?:for )?(?:my |an outfit for |something for )?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)[.! ]*$/i, 'what should i wear on $1'],
  [/^what(?:'?s| is) (?:planned|the plan|my plan|on) (?:for |on )?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)[?.! ]*$/i, 'what did i plan for $1'],
  [/^what (?:can|should|do) i wear (?:for )?(?:the next )?([2-6]|two|three|four|five|six) days(?: in a row)?[?.! ]*$/i, 'plan the next $1 days'],
  [/^(?:can|should|could) i wear red (?:to|at) (?:a|the|my .*?) wedding\b.*/i, 'is red okay for a wedding'],
  [/\bmake ?up (?:for|with) (?:this|that|my) (?:outfit|look)\b/i, 'makeup'],
  [/^(?:it'?s |finally )?sweater weather[!. ]*$/i, 'what goes with my sweater'],
  [/^layering(?: ideas| tips| help)?[?.! ]*$/i, 'how to layer'],
  [/^(?:the |this |my )?weekend(?: (?:look|outfit|vibes))?[?.! ]*$/i, 'casual outfit for today'],
  [/^something (?:calm|quiet|plain|muted|subtle|understated|simple)(?:er)?[?.! ]*$/i, 'neutral outfit'],
  [/^(?:how (?:do|can|should) i (?:wear|style) (?:a|my|the) suit (?:casual(?:ly)?|every ?day)|casual suit(?: look| outfit)?)[?.! ]*$/i, 'dress down my suit'],
  [/^(?:where(?:'?s| is| are|'?re) my|find my|show(?: me)? my|look up my) (?!saved|fav|order|package|clothes|closet|week|plan|outfit|wish|style|refund|delivery|data|backup|photos?|settings|money)([a-z][a-z -]*?)[?.! ]*$/i, 'do i own $1'],
  [/^which (?:of my )?(?:clothes|pieces|things|items)(?: (?:do i own|of mine))? (?:match|go|work|goes|matches)(?:es)?(?: together)?(?: the)? (?:best|most|with (?:the most|everything))[?.! ]*$/i, 'what is the best piece i own'],
  [/^(?:what'?s |what is |which is |which )?my most (?:versatile|useful|matchable) (?:piece|item|thing|clothes)?[?.! ]*$/i, 'what is the best piece i own'],
  [/^what do i (?:wear|use) (?:the )?least[?.! ]*$/i, 'what do i never wear'],
  [/^(?:qu[eé] me pongo|qu[eé] (?:puedo|debo) (?:ponerme|usar)|was soll ich anziehen|was ziehe ich an|que (?:dois-je|puis-je) (?:porter|mettre)|bug[uü]n ne giy(?:sem|eyim|meliyim)|ne giy(?:sem|eyim|meliyim))\b.*$/i, 'what should i wear today'],
  [/\b(?:want|need|time for|ready for|give me) a (?:whole |completely |totally )?(?:new|fresh|different) (?:look|style|vibe|me)\b/i, 'i am bored of my clothes'],
  [/^(?:what|which) (shoes|jacket|coat) (?:when|if|for when) it'?s (?:wet|raining|rainy|slushy)[?.! ]*$/i, 'which $1 for the rain'],
  [/^i(?:'m| am)? (?:going|gonna go) to see (?!(?:a|an|the|my|some|him|her|them|you|friends?|family|if|what|how|someone|santa|snow|grandma|grandpa)\b)[a-z' &]+?(?: live| in concert)?(?: tomorrow| tonight| on [a-z]+day)?[?.! ]*$/i, 'concert outfit'],
  [/^going to see (?!(?:a|an|the|my|some|him|her|them|you|friends?|family|if|what|how|someone|santa|snow|grandma|grandpa)\b)[a-z' &]+?(?: live| in concert)?(?: tomorrow| tonight| on [a-z]+day)?[?.! ]*$/i, 'concert outfit'],
  [/^i (?:only|always) (?:like|wear|want) (?:to wear )?(black|white|grey|gray|navy|beige|neutrals?)(?: clothes)?[?.! ]*$/i, 'all $1 outfit'],
  [/^(?:i want |give me |show me |wear )?(?:to (?:look|feel) |something |an? )?(?:sexy|hot|flirty)(?: outfits?| looks?| fits?| something)?(?: for (?:a |my )?(?:date|tonight|night out|club|party|anniversary))?[?.! ]*$/i, 'cocktail party outfit'],
  [/^(?:i need |give me |dress me |i want |show me )(?:some |my )?(?:outfits?|looks?|clothes|fits)?(?: to wear)? ?for (?:the|this|next|a|my) (?:whole |entire |work |school )?week(?: ahead)?[?.! ]*$/i, 'plan my week'],
  [/^(?:i'?m |i am |i )?(?:turn(?:ing)?) (?:\d\d|thirty|forty|fifty|sixty)\b.*$/i, 'my birthday outfit'],
  [/\b(?:a |my |the )?(?:(?:little )?kid'?s?'?|children'?s|toddler'?s?|\d[ -]year[ -]old'?s?) (?:\d(?:st|nd|rd|th) )?(?:birthday party|birthday|party)\b/i, 'casual outfit for the playground'],
  [/^(?:why do |but )?i (?:never|hardly|barely|rarely|don'?t ever) (?:really |actually |even )?wear my ([a-z' -]+?)(?: anymore| enough| much)?[?.! ]*$/i, 'how do i wear my $1'],
  [/\bthe function\b/gi, 'the party'],
  [/\bkickback\b/gi, 'house party'],
  [/^(?:yo |ok |so )*(?:i )?need (?:an? )?(?:new )?(?:outfit|fit|look)s? (?:for|to)\b/i, 'outfit for'],
  [/^what(?:'?s| is) the (?:move|fit|vibe|look) (?:for|to)\b/i, 'outfit for'],
  [/^(?:what would you (?:change|fix)|how (?:would|do|can) (?:you|i) (?:improve|fix|upgrade)) (?:about |in |with )?(?:my )(?:wardrobe|closet|clothes)[?.! ]*$/i, 'what am i missing'],
  [/^(?:everything|all) (?:i own|my clothes) (?:is|are|sucks?|looks?)(?: so| all)? ?(?:ugly|boring|bad|trash|old|the same|awful|terrible)?[?.! ]*$/i, 'i hate all my clothes'],
  [/^(?:something|anything) (?:that isn'?t|that'?s not|not|less) (?:so |too )?(?:boring|basic|plain)[?.! ]*$/i, 'surprise me'],
  [/^(?:its|it'?s|it is) (?:like |about |around |maybe )(-?\d{1,3})(?: out(?:side)?)?[?.! ]*$/i, 'it is $1 degrees outside'],
  [/\broadtrip(s?)\b/gi, 'road trip$1'],
  [/\bday ?trips?\b/gi, 'walking around all day'],
  [/^(?:(?:an? |my )?(?:outfit|look)s? (?:for|on) (?:a |the |my |our )?(?:long )?road trip|(?:long )?road trip (?:outfit|look|fit)s?)[?.! ]*$/i, 'outfit for a long car ride'],
  [/\binformal\b/gi, 'casual'],
  [/\b(?:public transport(?:ation)?|train|bus|subway|morning|daily|long)? ?commut(?:e|ing)(?: to (?:work|the office))?\b/gi, ' going to work '],
  [/\b(?:passport|visa|license|linkedin|id) (?:photo|picture|pic)s?\b/gi, 'headshot'],
  [/^(?:i (?:want|need|have) to |how (?:do|can) i |help me )?(?:look|be|feel) (?:more )?(?:attractive|hot|sexy|good looking|handsome|pretty|beautiful|gorgeous|stunning|cute)(?: (?:tonight|today|for (?:him|her|them)))?[?.! ]*$/i, 'outfit for a date'],
  [/\b(?:taking|riding|catching|on) (?:the )?(?:train|bus|subway|metro) to (?:see|visit) (?:my|a|some|the)\b/gi, 'visiting my'],
  [/\bice cream social\b/gi, 'coffee with friends'],
  [/\b(?:dog|cat|pet|golden retriever|husky) (?:hairs?|fur) (?:on|all over|off)\b/gi, 'pet hair on'],
  [/^(?:hi |hey |ok |so )*i (?:just )?(?:need|want) (?:something|smth|an? (?:look|fit)) (?:nice |cute |good |new )?(?:for|to wear (?:for|to)) (?=(?:my |the |a |an |our )?(?:eid|iftar|christmas|thanksgiving|dinner|brunch|lunch|church|mosque|jummah|work|school|a date|date|wedding|party|birthday|funeral|interview|graduation|meeting|tonight|tomorrow|today)\b)/i, 'outfit for '],
  [/\bi (?:need|want|have|gotta|got) to look (?:nice|good|decent|sharp|put together|presentable)(?: (?:asap|fast|quick(?:ly)?|now|right now|today))?\b/gi, 'nice dinner outfit'],
  [/\b(?:henna|mehndi|mehendi|sangeet) (?:night|party)?\b/gi, 'eid party '],
  [/^(?:only |just )?(?:long|full) ?sleeves?(?: only| please)*[?.! ]*$|^(?:only )?tops? with (?:long )?sleeves[?.! ]*$/i, 'cover my arms'],
  [/^(?:nothing|no|not) (?:too )?(?:see[- ]through|sheer)(?: please)?[?.! ]*$/i, 'cover my arms'],
  [/^(?:and |but |ok |maybe |do )*(boots|heels|sneakers|flats|loafers|sandals)(?: instead)[?.! ]*$/i, 'with $1'],
  [/^(?:(?:is|isn'?t) (?:it|this|that) )?(?:covered enough|modest enough|too (?:revealing|short|tight|low|low[- ]cut|skimpy))(?: enough)?[?.! ]*$/i, 'something modest'],
  [/^(?:and |but |ok )*without (?:showing|baring) (?:off )?(?:my |any )?(legs|arms|shoulders|skin|knees|stomach)[?.! ]*$/i, 'cover my $1'],
  [/^(?!.*\bcan you do\b)(?:so |ok |well )*what can (?:i|we|you) (?:make|put together|do)(?: with (?:this|that|it|these|what i have|what i own|my clothes))?[?.! ]*$/i, 'what outfits can i make'],
  [/^(?:and |but |it'?s |that'?s |its |a bit |a little |way )*(?:too tight|less tight|looser|baggier)[?.! ]*$|^(?:and |but |maybe |some )*(?:loose|baggy|looser|baggier) (?:ones?|fit|clothes)[?.! ]*$|^(?:something |more )(?:baggy|baggier|looser|less tight|not tight)[?.! ]*$/i, 'something comfortable'],
  [/^(?:and |but )*(?:it'?s |its |for )(?:like |about |a )?(?:\d+|two|three|four|five|six|seven|eight|nine|ten|twelve) hours?(?: long| flight)?[?.! ]*$/i, 'something comfortable'],
  [/^(?:what |how do i |i want to |help me )?match(?:es|ing)? (?:with )?my ([a-z][a-z ]*?)[?.! ]*$/i, 'what goes with my $1'],
  [/^any ((?:[a-z]+ )?(?:jeans|sweaters?|boots|shirts?|dress(?:es)?|skirts?|jackets?|coats?|sneakers|heels|hoodies?|blazers?|trousers|pants|chinos|shorts|bags?|hats?|belts?|scar(?:f|ves)|tees|t-?shirts|loafers|sandals))(?: in (?:my|the) closet| i (?:own|have))?[?.! ]*$/i, 'do i own $1'],
  [/^(?:it'?s |that'?s |looks |feels |a (?:bit|little) |way )*too (?:stiff|uptight|serious|buttoned[- ]up|corporate)(?: for me)?[?.! ]*$/i, 'more relaxed'],
  [/^(?:i'?ll be |i'?m )?standing (?:up )?(?:the whole (?:time|night|day)|all (?:day|night)|for hours)[?.! ]*$/i, 'something comfortable for walking all day'],
  [/^(i(?:'?m| am) [a-z' ]+?) and (?:i )?(?:need|want) (?:something|an outfit|clothes|a look)(?: to wear)? (?:for|to) (.+?)[?.! ]*$/i, 'what should i wear to $2, $1'],
  [/^(?:and |but |ok |just )*not (?:too |so )?(?:boring|plain|basic|bland|dull)[?.! ]*$/i, 'more colorful'],
  [/^(?:the |my |our )?team(?:'?s)? (?:colou?rs? )?(?:is|are|wears) ([a-z]+)(?: and [a-z]+)?[?.! ]*$/i, 'something $1'],
  [/^(?:an? |my )?evening out[?.! ]*$/i, 'what should i wear for a night out'],
  [/^(?:an? )?umbrella[?.! ]*$/i, 'do i need an umbrella'],
  [/^(?:show me |let me see |open |see )(?:my |the )(?:closet|clothes|wardrobe)[?.! ]*$/i, "what's in my closet"],
  [/^(?:whats?|what'?s|show me|give me) something different[?.! ]*$/i, 'i am bored of my clothes'],
  [/^(?:please )?add (?:some |a bit of |a little )?colou?r[?.! ]*$/i, 'something colorful'],
  [/^(?:and |but |a bit |it'?s |that'?s )*(?:too |nothing (?:too )?|less |not so |not too |no )(?:sparkly|shiny|glittery|blingy|sparkle|bling|glitter)[?.! ]*$/i, 'no jewelry'],
  [/^(?:and |but |a bit )*(?:more |some |add )(?:sparkle|bling|shine|glitter|jewelry)[?.! ]*$|^(?:more )?(?:sparkly|sparklier|shinier)[?.! ]*$/i, 'with jewelry'],
  [/^(should i (?:wear|bring|take) .+?),? or (?:nah|not|no)[?.! ]*$/i, '$1'],
  [/\b(?:rich (?:person|people|kid|guy|girl|man|woman)|millionaire|billionaire)s?\b/gi, 'old money style'],
  [/^(?:something |kinda |a bit )?(?:nice|fancy|dressy|smart|formal|dressed up) but (?:like )?not (?:too |that |so |super )?(?:nice|fancy|formal|dressy|much|dressed up)[?.! ]*$/i, 'smart casual outfit'],
  [/\b(need|want|good|cute|nice|a|new) (?:a |an )?(?:out)?fit (?:4|for)\b/gi, '$1 an outfit for'],
  [/\ba an outfit\b/gi, 'an outfit'],
  [/\b(good|cute|nice|new) an outfit\b/gi, '$1 outfit'],
  [/^(?:(?:ok|okay|but|so|like|um|uh|and|yeah) )+(with (?:the |my |some )?[a-z]+)[?.! ]*$/i, '$1'],
  [/\b(?:something|anything|an outfit|clothes) (?:that )?(?:i|we) can dance in\b/gi, 'what should i wear to go dancing'],
  [/\bpic day\b/gi, 'picture day'],
  [/^(?:my|our|the) (?:flight|plane)(?:'?s| is| leaves| takes off)? (?:at|is at|in|tomorrow|tonight|today)\b.*$/i, 'what should i wear on the plane, something comfortable'],
  [/^((?:black|white|navy|grey|gray|blue|brown|tan|beige|green|red) [a-z]+) ((?:black|white|navy|grey|gray|blue|brown|tan|beige|green|red) (?:shoes|boots|sneakers|loafers|belt|jacket|coat|sweater|shirt|tee))[?.! ]*$/i, '$1 and $2'],
  [/^(?:the )?(?:parent[- ]teacher|back to school|open house) (?:night|conference|meeting|evening)[?.! ]*$/i, 'what should i wear to a school meeting'],
  [/^(?:i'?m|im|i am|still|we'?re) (?:so |really |too |kinda |a bit |still )*(?:cold|freezing|chilly)[.! ]*$/i, 'something warmer to wear today'],
  [/^(?:what'?s|whats) the plan for (nye|new year'?s(?: eve)?|christmas|thanksgiving|halloween|easter|eid|the party|the wedding|my birthday)[?.! ]*$/i, 'what should i wear for $1'],
  [/^(.{4,40}?),? but (?:we'?re |i'?m |its |it'?s )?(?:just )?(?:at home|staying (?:in|home)|on the couch|at my place|at ours)[?.! ]*$/i, '$1 at home, no heels'],
  [/^(?:it'?s |its |for )?boxing day[?.! ]*$/i, 'what should i wear for a lazy day with family'],
  [/^(?:i )?(?:just )?(?:got|was given|received) an? (?:new )?([a-z]+) for (?:christmas|my birthday|xmas|hanukkah|eid),?(?: and| so)? (?:what|how) (?:do|should|can|would) i (?:wear|style) (?:it|that)(?: with)?[?.! ]*$/i, 'what goes with a $1'],
  [/\bnye\b/gi, "new year's eve"],
  [/\b(?:swimming|swim)(?: (?:lessons?|class|party))? with (?:the |my )?(?:kids?|family|friends)\b/gi, 'a day at the pool'],
  [/\b(?:running|jogging|a run|a jog) (?:outside|outdoors)\b/gi, 'a run'],
  [/^(?:i'?ve|ive|i have|i) (?:only |just )?(?:worn|wore|been wearing|been in|lived in) (?:the same |my )?([a-z]+) (?:all week|every day(?: this week)?|the whole week|for days)[?.! ]*$/i, 'what should i wear today, no $1'],
  [/^(?:i )?(?:only |just )?(?:have|own|got) (?:only |just )?(?:a few|like \d|barely any|hardly any|not many|very few|\d) (?:clothes|things|pieces|items)[?.! ]*$/i, 'what should i buy first'],
  [/^what (?:can|could) i (?:make|do|wear) with (?:only |just )?(?:\d|two|three|four|five|a few|so few|these few) (?:things|pieces|clothes|items)[?.! ]*$/i, 'show me outfits'],
  [/^(?:that'?s |its |it'?s |this is |looks )?(?:a bit |way |a little |kinda )?too (?:goth(?:ic|y)?|emo|dark|gloomy|depressing|sad|black)[?.! ]*$/i, 'lighter colors please'],
  [/^(?:make it |something |a bit |more )*(?:softer|gentler?|sweeter|less (?:harsh|edgy|tough|aggressive))[?.! ]*$/i, 'lighter colors please'],
  [/^(?:less|fewer) (stripes|prints|patterns|logos|layers|jewelry|black|color|colour|denim|leather)[?.! ]*$/i, 'no $1'],
  [/^(?:what'?s|whats|what is|name|tell me|pick) (?:the )?(?:one|single|1) (?:thing|piece|item) (?:that )?(?:i should|should i|to) (?:buy|get)(?: next| first)?[?.! ]*$/i, 'what should i buy first'],
  [/^(?:i (?:have|got) )?(?:birthday|christmas|gift|holiday) (?:money|cash|card)s?,? ?(?:(?:so )?what should i (?:get|buy)|to spend|ideas)?[?.! ]*$/i, 'what should i buy next'],
  [/^what (?:do|have) you (?:know|learned|learnt|figured out) about (?:me|my style|my taste)[?.! ]*$/i, 'what is my style'],
  [/^what(?:'?s| are|s) (?:all )?(?:my|the) (shoes|tops|shirts|sweaters|pants|trousers|jeans|jackets|coats|dresses|skirts|bags|boots|sneakers|hats)(?: (?:do i have|again))?[?.! ]*$/i, 'show me my $1'],
  [/^what (shoes|tops|shirts|sweaters|pants|trousers|jeans|jackets|coats|dresses|skirts|bags|boots|sneakers|hats) do i (?:have|own)[?.! ]*$/i, 'show me my $1'],
  [/^(.*?)\b(?:job )?interview\b (?:at|with|for) (?:a |an |my )?(?:(?:tech|small|local|cool|creative|design) )*(startup|start-up|agency|studio|cafe|coffee shop|restaurant|bar|store|shop|gym|retail(?: job| store)?|warehouse|tech company|bakery)((?: (?:tomorrow|today|next week|on \w+day|\w+day))?)[?.! ]*$/i, '$1smart casual outfit for the office$3, a good first impression at a relaxed place, no slip dress'],
  [/^(?:the |a |my )?(?:top |bottom |last )?buttons? (?:is |are |has )?(?:missing|came off|fell off|popped off|loose|gone)(?: (?:on|from|off) (?:my |the )?[a-z ]+)?[?.! ]*$/i, 'how do i fix a lost button'],
  [/^(?:a )?conference,? (?:for )?(\d|two|three|four|five) days[?.! ]*$/i, '$1 day work trip'],
  [/^(?:a )?(\d|two|three|four|five)[- ]day conference[?.! ]*$/i, '$1 day work trip'],
  [/^(?:still |nope?,? ?|nah,? ?)+(?:no|not (?:it|that|feeling it|right|quite)|nope|meh)?[?.! ]*$/i, 'something else'],
  [/^(?:something )?(?:loose|baggy|roomy|flowy)(?: fit(?:ting)?)?(?: please| only)?[?.! ]*$/i, 'something loose and comfortable'],
  [/^(?:for |i'?m going )?(?:swimming|swim)[?.! ]*$/i, 'a day at the pool'],
  [/^(?:it'?s |its )?at (?:my |his |her |their |the )?(?:boss|parents|in[- ]laws|client)(?:'?s'?)?(?: (?:house|place|home))?[?.! ]*$/i, 'a bit dressier'],
  [/^(?:something |an outfit |what )?(?:to impress |to wear (?:for|around) |for )?(?:my crush|a (?:guy|girl|boy) i like)(?: (?:will|would) (?:notice|like))?[?.! ]*$/i, 'a first date'],
  [/^(?:drip me(?: out)?|give me drip|make me drippy|i want drip)[?.! ]*$/i, 'streetwear'],
  [/^(?:clean|wash|dry ?clean|iron|steam|press) (?:my |the |a )?suit[?.! ]*$/i, 'how do i clean my suit'],
  [/^(?:so |ok |omg |hey )*(?:my [a-z]+(?: [a-z]+)?|our friends?|a friend|(?:he|she|they)) (?:is|are|'s|'re|s) (?:finally )?getting (?:re)?married[^?]*$/i, 'what should i wear to a wedding'],
  [/^(?:i'?m|i am|we'?re|we are) getting married\b.*\b(?:today|tomorrow|this week|wear)\b.*$/i, 'what should i wear to a wedding'],
  [/^(?:i'?m )?(?:hang(?:ing|in)?|chill(?:ing|in)?|kick(?:ing|in) it|link(?:ing|in)?)(?: out)? (?:w|with|wit) (?:the |my |some )?(?:boys|girls|guys|homies|bros|friends|crew|gang|besties?|bro)(?: (?:today|tonight|later|tn|tmr|tomorrow))?[?.! ]*$/i, 'something casual to see friends'],
  [/^(?:what (?:do|should) i wear (?:to|for) )?(?:a |the )?house ?party(?: (?:tn|tonight|tomorrow|tmr|later))?[?.! ]*$/i, 'something casual to see friends'],
  [/^(?:layer|style|wear|rock|use) my ([a-z ]+?)[?.! ]*$/i, 'how do i style my $1'],
  [/^(?:i (?:only|just|mostly|always) wear|i live in|show me|give me) (hoodies|sweaters|jeans|sneakers|boots|dresses|skirts|leggings)[?.! ]*$/i, 'what goes with my $1'],
  [/^(hoodie|sweater|jeans|chinos|boots|sneakers?|loafers?|cardigan|skirt|dress|leather jacket|denim jacket) (?:fits?|outfits?|looks?|ideas?|inspo)(?: ideas?)?[?.! ]*$/i, 'what goes with my $1'],
  [/^(?:what (?:do|should) i wear (?:to|for|at) )?(?:(?:the|a|an|going to the|going to an?) )?(?:amusement park|theme park|water ?park|zoo|aquarium|disney ?(?:land|world)?|six flags|universal|state fair|street fair|flea market)\b.*$/i, 'something casual for walking all day outside'],
  [/^(?:a |the |quick )?(?:dog walk|walk(?:ing)? (?:the|my) dog|errands|grocery (?:run|store|shopping)|groceries)[?.! ]*$/i, 'something casual and easy for errands'],
  [/\bny eve\b|\bnew year'?s eve\b(?=.*\bat home\b)/i, 'nye'],
  [/^(?:a )?(?:hot girl|power|evening|morning|night|long) walk[?.! ]*$/i, 'something casual for walking all day outside'],
  [/^(?:ok(?:ay)?|yes|yeah|cool|nice|good|i like it)?,? ?but (?:not )?(?:the|those|these) (shoes|coat|jacket|top|sweater|pants|trousers|jeans|bag|scarf|boots|heels)[?.! ]*$/i, 'different $1'],
  [/^(?:i (?:want|have|got|wanna|can|need)(?: to| about)?(?: spend)?|let'?s spend|if i had|with) (?:about |around |only |up to )?\$?(\d{2,4}) ?(?:dollars|bucks|usd|\$)?(?: to spend)?(?: on clothes)?[?.! ]*$/i, 'what should i buy next under $$$1'],
  [/^(?:good|best|nice|high|better)[- ]?(?:quality )?(white tee|black tee|tee|t-?shirt|hoodie|sweater|jeans|coat|jacket|boots|sneakers|shirt)s?[?.! ]*$/i, 'find me a $1'],
  [/^(?:dupes?|alternatives?|something like|similar) (?:for|to|like)? ?(?:the )?(?:adidas |nike )?(sambas?|gazelles?|air force ones|af1s?|dunks|jordans|new balances?|converse|vans|golden goose)[?.! ]*$/i, 'find me sneakers'],
  [/^(?:it'?s |its |it got |its getting |it'?s getting |but )?colder(?: (?:now|today|outside|than that))?[?.! ]*$/i, 'something warmer'],
  [/^(?:so )?what (?:can|do|else can) (?:you|u|this app|hanger) (?:do|help (?:me )?with)[?.! ]*$/i, 'help'],
  [/^plan (?:for )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)[?.! ]*$/i, '$1'],
  [/^(?:can you |please )?(?:tone it down|calm it down|dial it (?:back|down)|less loud|less flashy|less busy|quieter)(?: a (?:bit|little))?[?.! ]*$/i, 'less colorful'],
  // Every way of ruling something out.
  [/\b(?:with|that has|that'?s got|has|have|wear|wearing) nothing (?:in )?(black|white|gr[ae]y|navy|blue|brown|tan|beige|camel|cream|green|olive|red|burgundy|pink|purple|yellow|orange|denim|leather|wool|stripes|prints|patterns)\b/gi, 'no $1'],
  [/\bwithout any(?:thing)? (?:in )?(black|white|gr[ae]y|navy|blue|brown|tan|beige|camel|cream|green|olive|red|burgundy|pink|purple|yellow|orange|denim|leather|wool|stripes|prints|patterns)\b/gi, 'no $1'],
  [/\b(?:that|which|but) (?:isn'?t|is not|aren'?t|are not|not) (black|white|gr[ae]y|navy|blue|brown|tan|beige|camel|cream|green|olive|red|burgundy|pink|purple|yellow|orange|denim|leather|wool|stripes|prints|patterns)\b/gi, 'no $1'],
  [/^(?:please )?nothing (?:in )?(black|white|gr[ae]y|navy|blue|brown|tan|beige|camel|cream|green|olive|red|burgundy|pink|purple|yellow|orange|denim|leather|wool|stripes|prints|patterns)(?: please| today)?[?.! ]*$/i, 'no $1'],
  [/^(?:please )?(?:don'?t|do not|never) (?:put|dress) me in (black|white|gr[ae]y|navy|blue|brown|tan|beige|camel|cream|green|olive|red|burgundy|pink|purple|yellow|orange|denim|leather|wool|stripes|prints|patterns)\b.*$/i, 'no $1'],
  [/^i(?:'?m| am) (?:so )?(?:sick|tired|bored|over) (?:of )?(?:wearing |all (?:this|the) )?(black|white|gr[ae]y|navy|blue|brown|tan|beige|camel|cream|green|olive|red|burgundy|pink|purple|yellow|orange|denim|leather|wool|stripes|prints|patterns)[?.! ]*$/i, 'no $1'],
  [/^i (?:hate|can'?t stand|never wear|don'?t (?:like|wear|want)) (?:wearing )?(black|white|gr[ae]y|navy|blue|brown|tan|beige|camel|cream|green|olive|red|burgundy|pink|purple|yellow|orange|denim|leather|wool|stripes|prints|patterns)[?.! ]*$/i, 'no $1'],
  [/\bnikes\b/gi, 'nike sneakers'],
  [/\b(pair of (?:\w+ )?)(adidas|asics|reeboks?|pumas?|hokas?|sauconys?)\b(?! (?:shoes|sneakers|trainers))/gi, '$1$2 sneakers'],
  [/^(?:show|open|find|see) (?:me )?(?:all )?(?:my |the )?saved(?: (?:outfits|looks|fits|ones))?[?.! ]*$/i, 'where are my saved outfits'],
  [/^(?:please |can you |can i )*(?:change|make|set|recolou?r|turn) (?:my|the) ([a-z -]+?) (?:to|into) (black|white|gr[ae]y|navy|blue|brown|tan|beige|camel|cream|green|olive|red|burgundy|pink|purple|yellow|orange|denim|leather|wool|stripes|prints|patterns)[?.! ]*$/i, 'rename my $1'],
  // "It's 75 and sunny", "75 today", "sunny and 75".
  [/\b(-?\d{1,3})(?=,? (?:and|but|with) (?:it'?s )?(?:very |really |super |partly |mostly |a bit )?(?:sunny|cloudy|clear|humid|dry|breezy|windy|rainy|raining|snowy|snowing|foggy|muggy|overcast|gray|grey|nice|gorgeous|beautiful)\b)/gi, '$1 degrees'],
  [/\b((?:sunny|cloudy|clear|humid|dry|breezy|windy|rainy|raining|snowy|snowing|foggy|muggy|overcast|gray|grey|nice|gorgeous|beautiful)(?:,| and| but)) (-?\d{1,3})(?=$|[?.!,]| (?:out|outside|today|tomorrow|tonight|here)\b)(?! degrees)/gi, '$1 $2 degrees'],
  [/^((?:its|it'?s|it is|it'?ll be|it will be|gonna be|going to be) (?:like |about |around |only |almost )?-?\d{2,3})(?= (?:out|outside|today|tomorrow|tonight|here)\b)/i, '$1 degrees'],
  [/^(\d{2,3})(?= (?:out|outside|today|tomorrow|tonight)\b)/i, '$1 degrees'],
  [/\b((?:its|it'?s|it is|it'?ll be) (?:like |about |around |only |almost )?\d{2,3})(?=,? (?:what|so what|how) |[.!?]*$)/i, '$1 degrees'],
  [/\b(?:which|what)(?: (?:piece|item|thing|one|clothes))? (?:do|have) i (?:wear|worn) (?:the )?least\b/i, 'what do i never wear'],
  [/\bphoto day\b/gi, 'picture day'],
  [/\bgender reveal\b/gi, 'baby shower'],
  [/^(?:a )?(?:day of )?thrift(?:ing|(?: store)? shopping) (?:day|trip|with (?:my )?\w+)[?.! ]*$/i, 'outfit for walking around all day'],
  [/^(?:my car|the car|my apartment|my house|my room|the bus|the train|my dorm) (?:has|have|got) no (?:heat|heating|heater)\b.*$/i, 'it is freezing'],
  [/^i(?:'?ll| will| have to|'?m going to)? (?:be )?sit(?:ting)? (?:down )?(?:all day|for hours)\b.*$/i, 'something comfortable for sitting all day'],
  [/^i(?:'?m| am) (?:1[3-9])(?: years old)?[?.! ]*$/i, 'something casual for school'],
  [/^(?:please )?surprise me[?.! ]*$|^(?:something|show me something|give me something) (?:unexpected|new|fresh|surprising)[?.! ]*$/i, 'i am bored of my clothes'],
  [/\bhow (?:many times|often|long)\b.*\bwear\b.*\b(jeans|sweater|shirt|tee|hoodie|bra|coat|suit)s?\b.*\b(?:before|without|between)\b.*$/i, 'how often should i wash my $1'],
  [/^((?:i )?(?:spilled |got |dropped )?(?:coffee|tea|wine|red wine|oil|grease|blood|ketchup|sauce|makeup|foundation|ink|grass|chocolate)) (?:is )?(?:all )?(?:on|over|down) my ([a-z ]+)$/i, '$1 stain on my $2'],
  [/^(?:i (?:really )?)?(?:love|like|loving|perfect|great|nice|yes|yep|ok|okay|cool|amazing|awesome)\b(?: (?:it|this|that|one))?(?: so much| a lot)?[,.! ]+(?:and |so |let'?s |please |can you |now |i'?ll |i will |i want to |i'?m going to |gonna )*(save|keep|wear|plan) (?:it|this|that)\b(.*)$/i, '$1 it$2'],
  [/^(?:(?:i have|i'?ve got|for) )?(?:a |an |my )?(?:long |short |overnight |red.?eye |early )*(?:flight|plane ride|airport)(?: tomorrow| today| tonight)?[.!?]*$/i, 'what should i wear on the plane, something comfortable'],
  [/^what(?: clothes| stuff| all)? do i (?:have|own)[ ?!.]*$/i, "what's in my closet"],
  [/^(?:for |i'?m going for )?((?:\d+|two|three|four|five|six|seven|ten|a few) (?:days|nights|weeks?)|(?:a |the )?(?:week|weekend)) in ([a-z' -]+)$/i, 'what should i pack for $1 in $2'],
  [/^.*\bwear (?:to|in|for) (?:bed|sleep)\b[ ?!.]*$/i, 'pajamas'],
  [/^.*\b(?:under|beneath) (?:a |the |my )?(?:graduation |grad |cap and )gown\b.*$/i, 'tips under the graduation gown'],
  [/^what (?:have i|did i|do i) never (?:worn|wore|wear)\b.*$|^what .*\bnever (?:worn|wear)\b.*$/, "what haven't i worn"],
  [/^(?:what'?s|what is) my (?:fav(?:ou?rite)?) colou?r$/, 'what color do i own most'],
  [/^(?:(?:so |too |that'?s |this is |kinda |a bit |bit )*(?:boring|plain|bland|dull|basic)|(?:(?:give me |i want |show me )?something|be|make it|a bit|more) (?:more )?(?:bold(?:er)?|louder|fun|crazy|wild|daring|spicy|exciting))$/, 'more colorful'],
  [/^(?:and |but |also )*i(?:'?ll| will| have to| need to|'?m going to|'?m gonna)? (?:have to |be )?(?:walk|stand)(?:ing)? (?:around )?(?:a lot|all (?:day|night)|for hours|the whole (?:day|time))[?.! ]*$/i, 'no heels'],
  [/^(?:it'?s |they said |the dress code is |dress code |just )*(?:business|smart|office|work) casual[?.! ]*$/i, 'what should i wear to the office'],
  [/^(?:and |but |ok )*with (boots|heels|sneakers|flats|loafers|sandals|tights)[?.! ]*$/i, 'with $1'],
  [/^(?:thanks?|thank you|thx|ty)\b.{0,30}$/i, 'thanks'],
  [/^(?:and |maybe |ok )*(?:something|make it|a bit)? ?(?:stretchy|comfy|loose|loose[- ]fitting|soft|cozy|cosy)[?.! ]*$/i, 'something comfortable'],
  [/^(?:help me (?:choose|decide|pick) )?between (?:my |the )?(.+?) (?:and|or) (?:my |the )?(.+)$/i, '$1 or $2'],
  [/^(?:show me |give me |make me |is there )?(?:one|an outfit|a look|something) (?:that )?i(?:'?ve| have) (?:never|not) (?:worn|tried)(?: before| yet)?[?.! ]*$/i, 'i am bored of my clothes'],
  [/^(?:and |so |ok )*what(?:'?s| is) (?:the )?(?:one|best|single) (?:thing|piece|item) (?:i should|to|should i) (?:get|buy|own)[?.! ]*$/i, 'what should i buy first'],
  [/^it'?s (?:friday|saturday|sunday|monday|tuesday|wednesday|thursday) night[?.! ]*$/i, 'what should i wear tonight'],
  [/^(?:(?:i'?m |we'?re )?(?:staying|stay) in(?: tonight)?)[?.! ]*$/i, 'what should i wear at home tonight'],
  [/^whats? (?:is |are )?in (?:style )?(?:for|this) (spring|summer|fall|autumn|winter)[?.! ]*$/i, 'what is in style for $1'],
  [/^(?:i (?:love|like) it|love it|perfect)[ ,]+(save|keep|wear|plan) it[!. ]*$/i, '$1 it'],
  [/^(?:do you think )(i have|i own|i wear) too (much|many)\b/i, 'do $1 too $2'],
  [/^(?:i want |i need |looking for )?(?!(?:i|we|just) (?:just |also |recently )?(?:got|bought|ordered|found|paid|have|own))(?:a |an |some )?([a-z ]+?),? (?:for|under|around) \$(\d+)(?: or (?:less|under))?[?.! ]*$/i, 'find me $1 under $$$2'],
  [/^(?:show me |i want |give me |how about |maybe )?something (?:more |a bit |a little |really )?(?:elegant|classy|fancy|chic|dressy|smart|sophisticated)[?.! ]*$/i, 'smart outfit, dressier'],
  [/^(?:show me |i want |give me |how about |maybe )?something (?:weird|funky|quirky|different and fun)[?.! ]*$/i, 'i am bored of my clothes'],
  [/^how to (style|wear|match|pair) ((?:a |an |my |the )?)(?=[a-z]+)(?!colou?rs?\b|socks?\b|patterns?\b|prints?\b)/i, 'how do i $1 $2'],
  [/^(?:what|which) colou?rs? match(?:es)? (?=my )/i, 'what colors go with '],
  [/^(?:what|which) colou?r (?!should|do|can)([a-z ]+?) (?:should i|do i|to) (?:get|buy)\b/i, 'find me $1'],
  [/^(?:how (?:do|can) i |can i |i want to )?(?:make|dress) (?:the|my) ((?!outfit|look|first|second|third|last|week|whole)[a-z][a-z -]*?) (?:look |feel |be )?(?:more |less |a (?:bit|little) (?:more )?)?(?:casual|down|everyday|relaxed)[?.! ]*$/i, 'casual outfit with my $1'],
  [/^(?:how (?:do|can) i |can i |i want to )?(?:make|dress) (?:the|my) ((?!outfit|look|first|second|third|last|week|whole)[a-z][a-z -]*?) (?:look |feel |be )?(?:more |less |a (?:bit|little) (?:more )?)?(?:dressy|dressier|fancy|fancier|smart|smarter|formal|up)[?.! ]*$/i, 'smart outfit with my $1'],
  [/^(?:how (?:do|can) i |can i |i want to )?dress down (?:the|my|a|an) ((?!suit)[a-z][a-z -]*?)[?.! ]*$/i, 'casual outfit with my $1'],
  [/^(?:how (?:do|can) i |can i |i want to )?dress up (?:the|my|a|an) ([a-z][a-z -]*?)[?.! ]*$/i, 'smart outfit with my $1'],
  [/^what'?s the (?:thing |piece |one )?(?:i wear (?:the )?most|most i wear)\b.*/i, 'what do i wear most'],
  [/\b(?:help me |i (?:want|need) to |how do i )?(?:downsiz(?:e|ing)|purge|thin out)\b(?: my (?:closet|wardrobe|clothes))?/i, 'what should i get rid of'],
  [/^i (?:look|dress) like (?:a|an|my) (?:dad|mom|grandpa|grandma|kid|child|slob|mess|bum|teenager)\b[?.! ]*$/i, 'i want to start dressing better'],
  [/\bhelp(?:ing)? (?:a |my )?(?:friend|brother|sister|mom|dad|someone|parents|buddy)s? move\b/i, 'casual outfit for moving day'],
  [/\b(should|do|can|could|to) (i |we )?(?:put|throw|toss) on\b(?! top| the| my| a )/i, '$1 $2wear'],
  [/^(?:and |ok )*with (?:what|which) (shoes|bag|jacket|coat|belt)[?.! ]*$/i, 'which $1'],
  [/^(?:is|isn'?t) (?:that|this|it) (?:too |a bit |kinda |kind of )*(?:boring|plain|basic|bland|dull)[?.! ]*$/i, 'more colorful'],
  [/^(?:and |but |just |something )*not (?:too |so )(?:try[- ]?hard|much|extra|over the top|fancy)[?.! ]*$/i, 'more relaxed'],
  [/^(?:and |but |ok )*(?:what|how) about (?:at night|in the evening|evenings?|for (?:the |an )?evening)[?.! ]*$/i, 'what about for a night out'],
  [/^.*\b(?:gained|put on)\b.*\b(?:weight|pounds|kilos|lbs?)\b.*$/, 'i gained weight'],
  [/^how (?:do|can|to)\b.*\b(?:cheap|basic|simple)\b.*\blook (?:more )?(?:expensive|rich)\b.*$/, 'how do i look expensive'],
  [/^compare (?:my |the )?(.+?) (?:and|with|to|vs\.?|versus) (?:my |the )?(.+)$/i, '$1 or $2'],
  [/^how (?:many days|long)(?: has it been| is it)?(?: ago)? since i(?:'ve| have)? (?:last )?(?:wore|worn) /i, 'when did i last wear '],
  [/^(?:which|what) (?:piece|item|thing|of my (?:clothes|pieces))(?: of mine)? (?:costs?|cost) (?:me )?(?:the )?most\??$/i, 'what is my most expensive piece'],
];
const NUMBERS: Record<string, number> = { ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, 'a hundred': 100, 'one hundred': 100, hundred: 100, 'two hundred': 200, 'three hundred': 300, 'four hundred': 400, 'five hundred': 500 };
const COUNT = Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|');
const SPOKEN = new RegExp(`\\b(${COUNT}) (?:bucks|dollars)\\b`, 'gi');
const LIMIT = new RegExp(`\\b(under|below|less than|more than|up to|max) (?:like |about )?(${COUNT})\\b(?! (?:percent|degrees|years|pieces|outfits))`, 'gi');
/** The microphone writes "a hundred bucks" and "under fifty": as digits with a dollar sign, so prices are found. */
const money = (q: string) =>
  q
    .replace(SPOKEN, (_, n: string) => `$${NUMBERS[n.toLowerCase()]}`)
    .replace(LIMIT, (_, lead: string, n: string) => `${lead} $${NUMBERS[n.toLowerCase()]}`)
    .replace(/\bmax(?:imum)? \$?(\d{2,4})\b(?! ?(?:pieces|outfits|days|degrees))/i, 'under $$$1');
export const tidy = (question: string) => SLIPS.reduce((q, [re, right]) => q.replace(re, right), money(question));

/** "In July", "and it's cold", "it's outside": more about the same plan, not a new one. */
const ABOUT_IT = /^(?:(?:and|but|also|oh|wait|well|actually|what if|ok|if|so) )*(?:(?:it'?s|it is|it'?ll be|it will be|it might be|it gets|it(?= (?:rain|snow))|we'?re|i'?ll be|i'?m) )?(?:(?:going to|gonna|be|really|very|so|super|kinda|pretty|a bit|quite|get) )*(?:cold|hot|warm|freezing|chilly|windy|humid|rain\w*|snow\w*|outside|outdoors?|inside|indoors?|in (?:the )?(?:winter|summer|spring|fall|autumn|january|february|march|april|may|june|july|august|september|october|november|december|morning|evening|afternoon)|at night|during the day|-?\d+ degrees|(?:at|on) the beach|on a boat|on grass)(?: (?:out|outside|though?|today|there|too|as well|tonight|that day))*$/;

/** The whole question a short follow-up stands for, or nothing when it stands on its own. */
export function carry(question: string, before: string, had: Had): string | undefined {
  const q = question.toLowerCase().replace(/’/g, "'").replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  const prev = before.toLowerCase().replace(/[?!]+$/g, '').trim();
  if (had.outfits && ABOUT_IT.test(q)) return `${prev}, ${q.replace(/^(?:(?:and|but|also|oh|wait|well|actually|ok|so) )+/, '').replace(/^(cold|hot|warm|chilly|windy|humid)\b/, 'it’s $1')}`;
  const bare = prev.replace(/^(?:so |ok )?should i (?:buy|get) (?:a |an |some )?/, 'show me ').replace(/\b(under|below|less than|up to|max) [$£€₺¥₹₩]?\d+( dollars| bucks)?/g, '').replace(/\s+/g, ' ').trim();
  // "Miami next week", then "for 5 days".
  const days = had.trip && /^(?:(?:for|it'?s|just|only|actually|about|like|maybe|we'?re there) )*((?:\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) (?:days?|nights?|weeks?)|(?:a |the )?(?:long )?weekend)$/.exec(q)?.[1];
  if (days) return `${prev.replace(/\b(?:next|this) week\b|\bfor (?:a|\d+|\w+) (?:days?|nights?|weeks?)\b|\b\d+[ -]days?\b/g, '').replace(/\s+/g, ' ').trim()}${/\b(?:trip|pack|travel)/.test(prev) ? '' : ' trip'} for ${days}`;
  // Packing goes on: "no heels", "with one nice dinner", "what should I pack".
  if (had.trip && /^(?:and |but |oh |yes )*(?:it'?s |its |we'?re |this is )?(?:all |mostly |just )?(?:for )?(?:a )?(?:work|business|fun|family|school|a conference|conference|meetings?)(?: trip)?$/.test(q)) return `${prev}, ${/work|business|conference|meeting/.test(q) ? 'for work' : 'casual'}`;
  if (had.trip && /^(?:and |but |ok |i (?:want|can|need) (?:to )?(?:only )?(?:bring|take|pack)? ?|only |just |with )*(?:one|1|a single) pair of shoes$/.test(q)) return `${prev}, one pair of shoes`;
  if (had.trip && /^(?:and |but |ok |only |just |i only (?:have|own) )*(?:one|1|a single) (?:suit|jacket|coat|bag|carry[- ]?on)(?: only)?$/.test(q)) return prev;
  if (had.trip && /^(?:and |ok |so )*what (?:should|do|else should) i (?:pack|bring|take)$/.test(q)) return prev;
  if (had.trip && /^(?:and |but |ok )*(?:no|without|not) (?:[a-z]+ ?){1,3}$/.test(q)) return `${prev}, ${q.replace(/^(?:and |but |ok )+/, '')}`;
  if (had.trip && /^(?:and |but |also |plus |with |there'?s |we have |i have |we(?:'re| are) going to |add |include |make room for |i need (?:something|an outfit|one) for |i also need (?:something|an outfit) for |something for |one |a |the |nice |fancy )*(?:dinner|wedding|party|beach|gym|meeting|hike|hiking|conference)s?$/.test(q)) return `${prev}${/\b(?:trip|pack|travel)/.test(prev) ? '' : ' trip'} with a ${/(\w+?)s?$/.exec(q)![1]}`;
  // "What do I wear with this skirt", then "the black one".
  const which = had.outfits && /^(?:the |my )([a-z]+) one$/.exec(q)?.[1];
  const base = which && /\bwith (?:my|this|the|that)\b/.test(prev) ? kindOf(prev) : undefined;
  if (which && base && SHADE.test(which)) return `what goes with my ${which} ${/chino|jean|slack|trouser|pant/.test(base[0]) ? 'trousers' : base[0]}`;
  // "Can I wear white to a wedding", then "what about red".
  const tint = /\b(?:can|could|should) i wear\b.*\bwedding\b|\bokay for a wedding\b/.test(prev) ? /^(?:and |or |ok |what about |how about |but )*([a-z]+)$/.exec(q)?.[1] : undefined;
  if (tint && SHADE.test(tint)) return `can i wear ${tint} to a wedding`;
  // "The black tee or the white one", then "for a first date".
  if (had.outfits && /^[a-z' -]+ or [a-z' -]+$/.test(prev) && /^(?:it'?s |its )?for (?:a |an |the |my )?[a-z]+(?: [a-z]+){0,2}$/.test(q)) return `${prev} ${q.replace(/^it'?s /, '')}`;
  // An interview tomorrow, then "brown shoes or black".
  const place = had.outfits && !/\bor\b/.test(prev) ? /\b((?:job )?interview|wedding|funeral|date|party|office|work|graduation|church|dinner|gala)\b/.exec(prev)?.[1] : undefined;
  if (place && /^(?:and |so )*(?:should i wear )?(?:the |my )?[a-z' -]+ or (?:the |my )?[a-z' -]+$/.test(q) && q.split(' ').length <= 8 && (kindOf(q) || SHADE.test(q))) return `${q} for ${/date|party|wedding|funeral|interview|gala|dinner/.test(place) ? 'a ' : ''}${place}`.replace('a interview', 'an interview');
  // Dressing for a wedding, then "is the floral dress ok".
  const ok = had.outfits && /^(?:and |so |ok )*(?:is|are|would|does|do|will) (?:the |my |a )?([a-z' -]+?) (?:be |look |looks )?(?:ok(?:ay)?|fine|good|alright|work|too much|appropriate|nice)(?: (?:for|with) (?:that|it|this))?$/.exec(q)?.[1];
  if (ok && kindOf(ok)) return `can i wear my ${ok}, ${prev}`;
  // "It's snowing, mine are leather", then "how do I protect them".
  if (/^(?:and |so |ok )*how (?:do|can) i (?:protect|waterproof|save|look after|take care of) (?:them|it)$/.test(q)) return `how do i protect my ${kindOf(prev)?.[0] ?? 'shoes'} from rain`;
  // "I spilled coffee on my shirt", then "it's silk".
  const cloth = /\b(?:stain|spill|wash|clean)/.test(prev) ? /^(?:and |but |oh |wait )*(?:it'?s|its|they'?re|the shirt is|it is) (?:made of |real |pure )?(silk|satin|wool|cashmere|linen|suede|leather|denim)$/.exec(q)?.[1] : undefined;
  if (cloth) return `how do i clean ${cloth}`;
  // "My wedding is in June", then "what color suit".
  const event = /\b(wedding|interview|funeral|gala|prom|graduation)\b/.exec(prev)?.[1];
  const what = event && /^(?:and |ok |so )*(?:what|which) (colou?r|kind of|type of) (suit|dress|shirt|tie|shoes)$/.exec(q);
  if (what) return `what ${what[1]} ${what[2]} for a ${event}`;
  // "I don't own a suit", then "should I buy one".
  const thing = /^(?:so |then |ok )*(?:should|do) i (?:buy|get|need|rent) (?:one|some)$/.test(q) ? kindOf(prev)?.[0] ?? /\b(suit|tie|belt|watch|tuxedo)\b/.exec(prev)?.[1] : undefined;
  if (thing) return `should i buy a ${SHADE.exec(prev) ? `${SHADE.exec(prev)![1]} ` : ''}${thing}`;
  if (had.picks) {
    // "I need shoes", then "for running".
    const use = /^for (?:the |a |my )?(running|work|winter|summer|spring|fall|hiking|gym|walking|wedding|travel(?:ing)?|snow|rain|school|the office|office)$/.exec(q)?.[1];
    if (use) return `${bare} for ${use}`;
    if (/^(any |show me |got |something |anything )?(cheaper|less expensive|more affordable|too expensive|too pricey|lower price)( ones?| options?| than that| stuff)?$/.test(q)) return `${bare} under ${Math.max(1, Math.ceil(had.low ?? 50) - 1)}`;
    const cap = /^(?:and |ok |but |something |ones? |anything )*(under|below|less than|up to|max) [$£€₺¥₹₩]?(\d+)( dollars| bucks)?$/.exec(q);
    if (cap) return `${bare.replace(/ (?:under|below|less than|up to|max) \$?\d+/, '')} under ${cap[2]}`;
    // "I need new shoes", then "not sneakers".
    const less = /^(?:and |but |ok )*(?:not|no|nothing(?: in)?|anything but|without) (?:an? |any |more |another )*([a-z]+)$/.exec(q)?.[1];
    if (less && kindOf(prev) && (kindOf(less) || SHADE.test(less) || /^(?:leather|suede|wool|denim|heels?|laces)$/.test(less)) && !kindOf(prev)![0].includes(less)) return `${prev.replace(/^i (?:want|need) (?:to (?:buy|get) )?/, 'find me ')}, not ${less}`;
    const tint = /^(?:and |but |ok |maybe )*(?:something|anything|ones?|one|in|some) (?:in )?([a-z]+)$/.exec(q)?.[1];
    const wanted = kindOf(prev.replace(/, not .*$/, ''))?.[0];
    if (tint && wanted && SHADE.test(tint) && !SHADE.test(prev)) return prev.replace(/^i (?:want|need) (?:to (?:buy|get) )?/, 'find me ').replace(wanted, `${tint} ${wanted}`);
  }
  // A gift stays a gift: "he's into golf".
  if (/\b(?:gift|present)\b/.test(prev) && /^(?:and |but |oh )*(?:he|she|they)(?:'?s|'?re| is| are| likes?| loves?| wears?| plays?| already| has| have)\b/.test(q)) return `${bare}, ${q}`;
  // "An outfit with my hoodie", then "for school".
  if (had.outfits && /\b(?:with|style|wear) my\b/.test(prev) && /^for (?:the |a |my )?[a-z]+(?: [a-z]+)?$/.test(q)) return `${prev} ${q}`;
  if (had.outfits && /^(?:and |can you |ok )*(?:add|put on|throw in|include) (?:a |an |my |some )?[a-z]+$/.test(q)) return `with ${q.split(' ').pop()}`;
  const lead = /^(and|ok|what about|how about|what if|maybe|or|in|same for|also|now)\b/.test(q);
  const rest = q.replace(/^(?:(?:and|ok|what about|how about|what if|maybe|or|in|same for|also|now|for)\b ?)+/, '').trim();
  if (!rest || rest.split(' ').length > 5) return undefined;
  const kind = kindOf(rest);
  const shade = SHADE.exec(rest)?.[1];
  if (!kind && !shade) return undefined;
  // Nothing in it but a piece, a color and small words.
  const left = rest.replace(kind?.[0] ?? '', ' ').replace(SHADE, ' ').replace(FILLER, ' ').replace(/\b(wool|leather|suede|denim|cotton|linen|silk)\b/, ' ').trim();
  if (left) return undefined;
  // "What goes with the chinos", then "and the black ones".
  if (had.outfits && lead && !kind && shade && /\bones?\b/.test(rest) && /\b(?:goes?|wear|pair|style) .*\bwith\b|\bstyle\b/.test(prev)) {
    const old = kindOf(prev);
    if (old) return `what goes with my ${shade} ${/chino|jean|slack|trouser|pant/.test(old[0]) ? 'trousers' : old[0]}`;
  }
  if (had.outfits && !/\bmy\b/.test(rest)) return undefined;
  if (!lead && !had.picks) return undefined;
  const old = kindOf(prev);
  if (!old) return undefined;
  const was = SHADE.exec(prev)?.[1];
  if (kind) {
    const thing = rest.replace(/^(my|the|a|an|some) /, '');
    const from = was && new RegExp(`\\b${was} (?:[a-z]+ )?${old[0]}`).exec(prev);
    return prev.replace(from ? from[0] : old[0], thing);
  }
  return was ? bare.replace(was, shade!) : bare.replace(old[0], `${shade} ${old[0]}`);
}

/** The last question asked, with everything it left unsaid filled in. */
/** Picking one of the pieces shown, or liking it: still the same search. */
const PICKING = /^(?:and |ok |so )*(?:(?:which|what)(?: one)?(?:'?s| is| do you| would you)? ?(?:the )?(?:best|better|like|recommend|your favou?rite)\b.*|(?:the |i like the )?(?:first|second|third|last)(?: one)?|(?:save|keep|like|love|heart) (?:it|that|them)|i (?:like|love|want) (?:it|that|them)|why|(?:in )?(?:what|which) colou?rs?)[?.! ]*$/i;
export const PRICE = /^(?:and |ok |so )*(?:how much(?: (?:is|are|does|do) (?:it|that|they|those|this)(?: costs?)?)?|what(?:['’]s| is| are) the prices?|(?:the )?price|what (?:does|do) (?:it|they|that) cost)[?.! ]*$/i;

export function lastAsked(history: Said[], lookup: (id: string) => Item | undefined): { asked?: string; had: Had } {
  let asked: string | undefined;
  let had: Had = { outfits: false, picks: false };
  let aside = false;
  for (const [n, t] of history.entries()) {
    // The price, or a remark that only got a nod, leaves the subject as it was.
    if (t.role === 'user' && asked && (PRICE.test(t.content) || (had.picks && PICKING.test(t.content)) || (had.picks && /^(?:ok )?(?:show me |any )?(?:more|others?|something else|anything else)[?.! ]*$/i.test(t.content)) || /^(?:Good to know|That one’s beyond me|Tell me what to leave out)/.test(history[n + 1]?.content ?? ''))) {
      aside = true;
      continue;
    }
    if (aside && t.role === 'assistant' && !t.picks?.length) {
      aside = false;
      continue;
    }
    aside = false;
    if (t.role === 'user') asked = (asked && carry(t.content, asked, had)) ?? t.content;
    else had = { trip: !!t.actions?.some((a) => a.type === 'go' && a.to === 'pack'), outfits: !!t.outfits?.length, picks: !!t.picks?.length || /^(?:Nothing like that|That’s everything like it)/.test(t.content), low: Math.min(...(t.picks ?? []).map((p) => worth(lookup(p.itemId)))) };
  }
  if (had.low === Infinity) had.low = undefined;
  return { asked, had };
}

/** The same talk with every short follow-up written out, so a later "warmer" still knows it was about the interview. */
export function writtenOut<T extends Said>(history: T[], lookup: (id: string) => Item | undefined): T[] {
  return history.map((t, n) => (t.role === 'user' ? { ...t, content: lastAsked(history.slice(0, n + 1).map((x) => ({ ...x, content: tidy(x.content) })), lookup).asked ?? t.content } : t));
}
