import { priceValue } from './money';
import type { Item } from '../types';
import { WORDS } from './words';
import { PALETTE } from './colors';

/** Follow-ups that only make sense after the question before them: "and my sweater?", "in grey", "cheaper ones". */

/** What the answer before showed. */
export interface Had {
  outfits: boolean;
  picks: boolean;
  /** The lowest price among the pieces shown. */
  low?: number;
}

export interface Said {
  role: 'user' | 'assistant';
  content: string;
  outfits?: { itemIds: string[] }[];
  picks?: { itemId: string }[];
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
  [/^what (?:can|should|do) i wear (?:for )?(?:the next )?([2-6]|two|three|four|five|six) days(?: in a row)?[?.! ]*$/i, 'show me $1 outfits'],
  [/^(?:can|should|could) i wear red (?:to|at) (?:a|the|my .*?) wedding\b.*/i, 'is red okay for a wedding'],
  [/\bmake ?up (?:for|with) (?:this|that|my) (?:outfit|look)\b/i, 'makeup'],
  [/^(?:it'?s |finally )?sweater weather[!. ]*$/i, 'what goes with my sweater'],
  [/^layering(?: ideas| tips| help)?[?.! ]*$/i, 'how to layer'],
  [/^(?:the |this |my )?weekend(?: (?:look|outfit|vibes))?[?.! ]*$/i, 'casual outfit for today'],
  [/^something (?:calm|quiet|plain|muted|subtle|understated|simple)(?:er)?[?.! ]*$/i, 'neutral outfit'],
  [/^(?:how (?:do|can|should) i (?:wear|style) (?:a|my|the) suit (?:casual(?:ly)?|every ?day)|casual suit(?: look| outfit)?)[?.! ]*$/i, 'dress down my suit'],
  [/^which (?:of my )?(?:clothes|pieces|things|items)(?: (?:do i own|of mine))? (?:match|go|work|goes|matches)(?:es)?(?: together)?(?: the)? (?:best|most|with (?:the most|everything))[?.! ]*$/i, 'what is the best piece i own'],
  [/^(?:what'?s |what is |which is |which )?my most (?:versatile|useful|matchable) (?:piece|item|thing|clothes)?[?.! ]*$/i, 'what is the best piece i own'],
  [/^what do i (?:wear|use) (?:the )?least[?.! ]*$/i, 'what do i never wear'],
  [/^(?:qu[eé] me pongo|qu[eé] (?:puedo|debo) (?:ponerme|usar)|was soll ich anziehen|was ziehe ich an|que (?:dois-je|puis-je) (?:porter|mettre)|bug[uü]n ne giy(?:sem|eyim|meliyim)|ne giy(?:sem|eyim|meliyim))\b.*$/i, 'what should i wear today'],
  [/^(?:please )?surprise me[?.! ]*$|^(?:something|show me something|give me something) (?:unexpected|new|fresh|surprising)[?.! ]*$/i, 'i am bored of my clothes'],
  [/\bhow (?:many times|often|long)\b.*\bwear\b.*\b(jeans|sweater|shirt|tee|hoodie|bra|coat|suit)s?\b.*\b(?:before|without|between)\b.*$/i, 'how often should i wash my $1'],
  [/^((?:i )?(?:spilled |got |dropped )?(?:coffee|tea|wine|red wine|oil|grease|blood|ketchup|sauce|makeup|foundation|ink|grass|chocolate)) (?:is )?(?:all )?(?:on|over|down) my ([a-z ]+)$/i, '$1 stain on my $2'],
  [/^(?:i (?:really )?)?(?:love|like|loving|perfect|great|nice|yes|yep|ok|okay|cool|amazing|awesome)\b(?: (?:it|this|that|one))?(?: so much| a lot)?[,.! ]+(?:and |so |let'?s |please |can you |now |i'?ll |i will |i want to |i'?m going to |gonna )*(save|keep|wear|plan) (?:it|this|that)\b(.*)$/i, '$1 it$2'],
  [/^(?:(?:i have|i'?ve got|for) )?(?:a |an |my )?(?:long |short |overnight |red.?eye |early )*(?:flight|plane ride|airport)(?: tomorrow| today| tonight)?[.!?]*$/i, 'what should i wear on the plane, something comfortable'],
  [/^what(?: clothes| stuff| all)? do i (?:have|own)[ ?!.]*$/i, "what's in my closet"],
  [/^((?:\d+|two|three|four|five|six|seven|ten|a few) (?:days|nights|weeks?)|(?:a |the )?(?:week|weekend)) in ([a-z' -]+)$/i, 'what should i pack for $1 in $2'],
  [/^.*\bwear (?:to|in|for) (?:bed|sleep)\b[ ?!.]*$/i, 'pajamas'],
  [/^.*\b(?:under|beneath) (?:a |the |my )?(?:graduation |grad |cap and )gown\b.*$/i, 'tips under the graduation gown'],
  [/^what (?:have i|did i|do i) never (?:worn|wore|wear)\b.*$|^what .*\bnever (?:worn|wear)\b.*$/, "what haven't i worn"],
  [/^(?:what'?s|what is) my (?:fav(?:ou?rite)?) colou?r$/, 'what color do i own most'],
  [/^(?:(?:so |too |that'?s |this is |kinda |a bit |bit )*(?:boring|plain|bland|dull|basic)|(?:something|be|make it|a bit|more) (?:more )?(?:bold(?:er)?|louder|fun|crazy|wild|daring|spicy|exciting))$/, 'more colorful'],
  [/^.*\b(?:gained|put on)\b.*\b(?:weight|pounds|kilos|lbs?)\b.*$/, 'i gained weight'],
  [/^how (?:do|can|to)\b.*\b(?:cheap|basic|simple)\b.*\blook (?:more )?(?:expensive|rich)\b.*$/, 'how do i look expensive'],
  [/^compare (?:my |the )?(.+?) (?:and|with|to|vs\.?|versus) (?:my |the )?(.+)$/i, '$1 or $2'],
  [/^how (?:many days|long)(?: has it been| is it)?(?: ago)? since i(?:'ve| have)? (?:last )?(?:wore|worn) /i, 'when did i last wear '],
  [/^(?:which|what) (?:piece|item|thing|of my (?:clothes|pieces))(?: of mine)? (?:costs?|cost) (?:me )?(?:the )?most\??$/i, 'what is my most expensive piece'],
];
export const tidy = (question: string) => SLIPS.reduce((q, [re, right]) => q.replace(re, right), question);

/** "In July", "and it's cold", "it's outside": more about the same plan, not a new one. */
const ABOUT_IT = /^(?:(?:and|but|also|oh|wait|well|actually|what if|ok|if|so) )*(?:(?:it'?s|it is|it'?ll be|it will be|it might be|it gets|it(?= (?:rain|snow))|we'?re|i'?ll be|i'?m) )?(?:(?:going to|gonna|be|really|very|so|super|kinda|pretty|a bit|quite|get) )*(?:cold|hot|warm|freezing|chilly|windy|humid|rain\w*|snow\w*|outside|outdoors?|inside|indoors?|in (?:the )?(?:winter|summer|spring|fall|autumn|january|february|march|april|may|june|july|august|september|october|november|december|morning|evening|afternoon)|at night|during the day|-?\d+ degrees|(?:at|on) the beach|on a boat|on grass)(?: (?:out|outside|though?|today|there|too|as well|tonight|that day))*$/;

/** The whole question a short follow-up stands for, or nothing when it stands on its own. */
export function carry(question: string, before: string, had: Had): string | undefined {
  const q = question.toLowerCase().replace(/’/g, "'").replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  const prev = before.toLowerCase().replace(/[?!]+$/g, '').trim();
  if (had.outfits && ABOUT_IT.test(q)) return `${prev}, ${q.replace(/^(?:(?:and|but|also|oh|wait|well|actually|ok|so) )+/, '').replace(/^(cold|hot|warm|chilly|windy|humid)\b/, 'it’s $1')}`;
  const bare = prev.replace(/\b(under|below|less than|up to|max) [$£€₺¥₹₩]?\d+( dollars| bucks)?/g, '').replace(/\s+/g, ' ').trim();
  if (had.picks) {
    if (/^(any |show me |got |something |anything )?(cheaper|less expensive|more affordable|too expensive|too pricey|lower price)( ones?| options?| than that| stuff)?$/.test(q)) return `${bare} under ${Math.max(1, Math.ceil(had.low ?? 50) - 1)}`;
    const cap = /^(?:and |ok |but |something |ones? |anything )*(under|below|less than|up to|max) [$£€₺¥₹₩]?(\d+)( dollars| bucks)?$/.exec(q);
    if (cap) return `${bare} under ${cap[2]}`;
  }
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
export function lastAsked(history: Said[], lookup: (id: string) => Item | undefined): { asked?: string; had: Had } {
  let asked: string | undefined;
  let had: Had = { outfits: false, picks: false };
  for (const t of history) {
    if (t.role === 'user') asked = (asked && carry(t.content, asked, had)) ?? t.content;
    else had = { outfits: !!t.outfits?.length, picks: !!t.picks?.length, low: Math.min(...(t.picks ?? []).map((p) => worth(lookup(p.itemId)))) };
  }
  if (had.low === Infinity) had.low = undefined;
  return { asked, had };
}

/** The same talk with every short follow-up written out, so a later "warmer" still knows it was about the interview. */
export function writtenOut<T extends Said>(history: T[], lookup: (id: string) => Item | undefined): T[] {
  return history.map((t, n) => (t.role === 'user' ? { ...t, content: lastAsked(history.slice(0, n + 1).map((x) => ({ ...x, content: tidy(x.content) })), lookup).asked ?? t.content } : t));
}
