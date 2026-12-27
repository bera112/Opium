import { codeAsked } from './glossary';
import type { AssistantTurn } from './assistant';
import type { Item } from '../types';
import { priceValue } from './money';
import { colorsIn, meant, placeOf } from './words';

/** The one kind of thing a line is about, like "jacket", or nothing. */
const shapeWord = (t: string) => {
  const w = meant(t, [])?.word;
  return w && !/^(?:black|white|brown|navy|grey|red|green|blue|beige|pink|leather)$/.test(w) ? w : undefined;
};

/**
 * What a short line means after what was just said. "It's in Bali" after "help me pack" is about
 * the trip, and "she's kind of fancy" after a date outfit asks for something dressier.
 * Gives back the full question, or the same words when they already stand alone.
 */
export function inThread(question: string, history: AssistantTurn[], own: Item[], lookup: (id: string) => Item | undefined): string {
  const q = question
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[?!.]+$/, '')
    .trim()
    .replace(/^(?:(?:and|ok|okay|so|but|oh|well|yes|yeah|also) )+/, '');
  const said = history[history.length - 1];
  if (!said || q.split(' ').length > 12) return question;
  const mine = history.filter((t) => t.role === 'user').map((t) => t.content);

  const isTrip = (t: AssistantTurn) => !!t.actions?.some((a) => a.type === 'go' && a.to === 'pack');
  const trip = history.slice(-6).map(isTrip).lastIndexOf(true);
  const packed = trip > 0;
  if (packed) {
    // The place and the length may each have come in their own line.
    const told = mine.slice(-4).reverse().map((t) => t.toLowerCase().replace(/[?!.]+$/, ''));
    const days = /\b(?:sun|mon|tues|wednes|thurs|fri|satur)day (?:to|through|until|till) (?:sun|mon|tues|wednes|thurs|fri|satur)day\b|\b(?:\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(?:day|night|week)s?\b|\b(?:long )?weekend\b/;
    const to = /\b(?:in|to) (?:the )?((?!(?:pack|go|bring|wear|my|a|an)\b)[a-z][a-z' ]*?)(?= for | in (?:the )?(?:winter|summer|spring|fall)|$)/;
    const where = told.map((t) => placeOf(t) ?? to.exec(t)?.[1]).find(Boolean);
    const long = told.map((t) => days.exec(t)?.[0]).find(Boolean);
    const place = /^(?:it'?s |its |it is |we'?re |we are |i'?m |i am )?(?:going |flying |heading )?(?:in|to) ([a-z][a-z' ]+)$/.exec(q)?.[1] ?? (placeOf(q) === q ? q : undefined);
    if (place && !/^(?:the )?(?:wash|laundry|morning|evening|office|gym|pack|bed|work|bring|wear|my|a)\b/.test(place)) return `pack for ${long ?? '5 days'} in ${place.replace(/ (?:for |on |from )*(?:sun|mon|tues|wednes|thurs|fri|satur)day.*$/, '')}`;
    const span = /^(?:it'?s |its |it is |we'?re there |i'?m there |we'?re going |i'?m going )?(?:for )?(?:about |like |only |just )?(?:a |the )?(.+)$/.exec(q)?.[1];
    const whole = /^(?:it'?s |its |we'?re there |i'?m there |we'?re going |i'?m going )?(?:for )?(?:about |like |only |just |make it )?((?:\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(?:day|night|week)s?|(?:a |the )?(?:long )?weekend)$/.exec(q)?.[1];
    if (/^(?!.*\bwear\b).*\b(?:pool|swim(?:ming)?|hot tub|jacuzzi|ocean)$/.test(q) && q.split(' ').length <= 9) return 'do i own swim trunks or a swimsuit';
    if (span && whole) return `pack for ${whole}${where ? ` in ${where}` : ''}`;
    const event = /^(?:(?:what|how) about |something |what (?:do|should|will) i wear )(?:for |to )(?:a |the )?(dinners?|breakfast|the beach|beach|hiking|sightseeing|a night out|nights? out|clubbing|the pool|pool)$/.exec(q)?.[1];
    if (event && where) return `what should i wear to ${event.replace(/^dinners$/, 'dinner')} in ${where}`;
  }

  // "And the boots?" after washing the jeans is about washing the boots.
  const care = !said.outfits?.length && !said.picks?.length ? [...mine].slice(-3).reverse().map((t) => /\b(wash|clean|iron|steam|dry|fold|store|hang|fix)\b/i.exec(t)?.[1]?.toLowerCase()).find(Boolean) : undefined;
  const next = care ? /^(?:(?:what|how) about )?(?:the |my |a )?([a-z' -]+)$/.exec(q)?.[1] : undefined;
  if (care && next && shapeWord(next) && next.split(' ').length <= 3) return `how do i ${care === 'wash' && meant(next, [])?.hit && /shoe|boot|sneaker|loafer|heel|sandal|trainer/.test(next) ? 'clean' : care} my ${next}`;

  // "Where can I get them?" about something they don't own.
  if (/^where (?:can|do|should|could) i (?:get|buy|find|order) (?:them|it|one|some|those|that)$/.test(q)) {
    const thing = [...mine].slice(-3).reverse().map(shapeWord).find(Boolean);
    if (thing) return `find me ${/s$/.test(thing) ? '' : 'a '}${thing}`;
  }
  if (/^(?:what about )?(?:my )?hair$/.test(q)) return 'what should i do with my hair';
  if (/^(?:what about )?(?:my )?make-?up$/.test(q)) return 'what makeup should i wear';

  // A dress code just explained, then "dress me for that".
  const code = !said.outfits?.length && !said.picks?.length ? codeAsked(mine[mine.length - 1] ?? '') : undefined;
  if (code && /^(?:(?:ok|so|now|then|please|can you|and) )*(?:(?:dress me|show me(?: an outfit| one)?|make me one|what (?:should|do|can|would) i wear|what do i (?:have|own)|do i have (?:anything|something)|an outfit|give me (?:one|an outfit)|something)(?: (?:for|like) (?:that|it|this))?|(?:for|like) (?:that|this))$/.test(q)) return `what should i wear to ${code}`;
  // In the middle of shopping, a kind of thing is what to look for next.
  const asked = [...mine].reverse().find((t) => /\b(?:buy|shop|find|need|get|under \$?\d+)\b/i.test(t));
  if (said.picks?.length && !said.outfits?.length) {
    // "Do I need these?" about what was just found: the first one gets an honest answer.
    const first = lookup(said.picks[0].itemId);
    if (first && /^(?:but |ok |so |and )*(?:(?:do i (?:really |actually )?need|should i (?:buy|get)|would you (?:buy|get)) (?:these|those|them|it|this|that|one|any of (?:these|those|them))|(?:is|are) (?:it|they|these|those|this|that) worth it)$/.test(q)) return `should i buy the ${first.name.toLowerCase()}`;
    const more = /^(?:maybe |like |something like |more like |i was thinking (?:of |about )?|i want |looking for )?(?:an? |some )([a-z]+(?: [a-z]+)?)$/.exec(q)?.[1];
    if (more && meant(more, []) && !/\b(?:outfit|look|bit|lot)\b/.test(more)) return `find me a ${more}`;
    if (shapeWord(q) && q.split(' ').length <= 2 && !own.some((i) => meant(q, [])!.hit(i))) return `find me ${/s$/.test(q) ? '' : 'a '}${q}`;
    const not = /^(?:not|no|nothing) ([a-z]+)$/.exec(q)?.[1];
    // "What should I buy", then "not a jacket" or "for summer".
    const last = [...mine].slice(-3).reverse().find((t) => /\bshould i (?:buy|get)\b/i.test(t)) ?? '';
    if (/\bshould i (?:buy|get)\b/i.test(last) && !shapeWord(last)) {
      const skip = /^(?:not|no|nothing|anything but) (?:an? |another |more |any )?([a-z-]+)$/.exec(q)?.[1];
      if (skip && shapeWord(skip)) return `${last.replace(/[?!.]+$/, '')}, not a ${skip}`;
      if (/^(?:something |anything )?for (?:spring|summer|fall|autumn|winter|work)$/.test(q)) return `what should i buy ${q.replace(/^(?:some|any)thing /, '')}`;
    }
    const kind = [...mine].slice(-4).reverse().map((t) => (/\b(?:not|no|without)\b/i.test(t) ? undefined : shapeWord(t))).find(Boolean) ?? (asked ? shapeWord(asked) : undefined);
    const price = /^(?:under|below|max|less than|up to) \$?(\d+)(?: (?:dollars|bucks))?$/.exec(q)?.[1];
    const least = Math.min(...said.picks.map((p) => lookup(p.itemId)).map((i) => (i && priceValue(i)) || Infinity));
    if (kind && least < Infinity && /^(?:anything |something |a |any )?(?:cheaper|less expensive)(?: ones?| options?)?$|^too (?:expensive|much|pricey)$/.test(q)) return `find me a ${kind} under ${Math.floor(least) - 1}`;
    const tint = /^(?:anything |something |any |show me )?(?:in )?([a-z]+(?: blue| green| red)?)(?: ones?)?$/.exec(q)?.[1];
    if (tint && !kind && colorsIn(tint).length) return `find me something ${tint}`;
    if (price && kind) return `find me a ${kind} under ${price}`;
    if (not && kind && /^(?:leather|suede|wool|denim|black|white|brown|navy|grey|gray|red|green|blue|beige|pink)$/.test(not)) return `find me a ${kind}, not ${not}`;
  }

  // A question in between ("is black ok?") doesn't take the outfit off the table.
  const worn = onScreen(history, lookup);
  if (worn?.length) {
    if (/^(?:i want to |i wanna |i'?d like to )?(?:look |to look )?(?:good|nice|cute|great) but (?:not )?(?:like |as if )?(?:i(?:'?m| am)? )?(?:not )?(?:didn'?t |don'?t )?(?:tr(?:y|ied|ying)|too much)(?: too)?(?: hard)?$/.test(q)) return 'more casual';
    if (/^(?:i )?(?:already )?(?:wore|worn|did) (?:that|this|it|these|those)(?: one)?(?: already)?(?: (?:last (?:week|night|time|friday|saturday|sunday)|yesterday|recently|before|the other day|on \w+day))?$|^(?:show me )?something (?:you|i) (?:haven'?t|havent|have not|didn'?t) (?:shown?|seen?|show me|shown me|worn|wear)(?: me)?(?: yet| before)?$/.test(q)) return 'something else';
    const when = /^(?:(?:what|how) about )?(?:on |for )?the weekend$/.test(q);
    if (when) return 'what should i wear on the weekend';
    // Who else will be there, and how they dress.
    const crowd = /^(?:she|he|they|it|the (?:place|restaurant|crowd|office)|everyone|his (?:family|parents)|her (?:family|parents)|my boss)(?:'?s|'?re| is| are| looks?) (?:kind of |kinda |a bit |a little |pretty |really |very |quite |so |super |always |all )*(fancy|classy|posh|elegant|dressy|formal|strict|conservative|old school|traditional|picky|bougie|stylish|well dressed|chill|casual|laid ?back|relaxed|low ?key|simple)$/.exec(q)?.[1];
    if (crowd) return /chill|casual|laid|relaxed|low|simple/.test(crowd) ? 'more casual' : 'dressier';
    const all = /^(?:everyone|everybody|they all|people|most people)(?: there)? (?:wears?|is wearing|will be in|is in|will wear) (?:a |an )?([a-z]+)$/.exec(q)?.[1] ?? /^(?:ok(?:ay)? )?(?:show me |try |use )(?:the |a |my )([a-z]+)(?: (?:instead|then|one))?$/.exec(q)?.[1];
    if (all && shapeWord(all) && own.some((i) => !i.away && meant(all, own)!.hit(i))) return `with the ${all}`;
    if (/^(?:it'?s |its )?(?:at |for )(?:a |an )?(?:small |tech )?(?:startup|start-up|tech company|agency|creative (?:company|agency))$/.test(q)) return 'more casual';
    const swap = /^(?:what if|can|could|should) i (?:just )?(?:wear|wore|do|use|put on) (?:the |my |a |an |some )?([a-z' -]+?)(?: instead| with (?:it|that|this))?$/.exec(q)?.[1];
    if (swap && meant(swap, own) && own.some((i) => meant(swap, own)!.hit(i)) && !worn.some((i) => meant(swap, own)!.hit(i))) return `with the ${swap}`;
    // The bag for that wedding, even when something else was said since.
    if (!said.outfits?.length && /^(?:what|which) (?:bag|purse|shoes|coat|jacket)$/.test(q)) {
      const at = history.map((t) => !!t.outfits?.length).lastIndexOf(true);
      const ask = history.slice(0, at).reverse().find((t) => t.role === 'user' && t.content.split(' ').length > 3)?.content;
      const bag = own.find((i) => i.shape === 'bag' && !i.away);
      if (ask && /bag|purse/.test(q) && bag) return `${ask.replace(/[?!.]+$/, '')} with my ${bag.name.toLowerCase()}`;
    }
    // "Add a jacket" with an outfit on screen goes on the outfit, not in the closet.
    const plus = /^(?:can (?:you|we) |please |maybe )*(?:add|put on|throw on|throw in|include) (?:a |an |my |the |some )?([a-z]+)(?: (?:to (?:it|that|this)|on top|over it))?$/.exec(q)?.[1];
    const over = plus && /^(?:jacket|coat|layer)$/.test(plus) && !own.some((i) => !i.away && meant(plus, own)!.hit(i)) ? own.find((i) => !i.away && i.category === 'outerwear') : undefined;
    if (over) return `with the ${over.name.toLowerCase()}`;
    if (plus && shapeWord(plus)) return own.some((i) => meant(plus, own)!.hit(i)) ? `with the ${plus}` : `do i own ${plus}`;
    const shine = /^(?:something )?(?:in|with) (gold|silver)$/.exec(q)?.[1];
    const shiny = shine && own.find((i) => !i.away && i.name.toLowerCase().includes(shine));
    if (shiny) return `with the ${shiny.name.toLowerCase()}`;
    // Turning one thing down, without saying what to put in its place.
    const lessOf = /^(?:a (?:bit|little) )?(?:less|not so much|too much) ([a-z]+)$/.exec(q)?.[1];
    if (lessOf && !/^(?:formal|dressy|fancy|casual)$/.test(lessOf) && colorsIn(lessOf).length) return `no ${lessOf}`;
    // Quieter for a funeral still means a funeral, and looser for yoga still means yoga.
    const plan = [...mine].slice(-4).reverse();
    if (/^(?:nothing|not|less|too|something) (?:too |so )?(?:bright|colou?rful|loud|flashy|dark|darker)$|^darker$/.test(q) && plan.some((t) => /\b(?:funeral|memorial|wake|burial|viewing)\b/i.test(t))) return 'what should i wear to a funeral, something darker';
    if (/^(?:it'?s |that'?s |a (?:bit|little) |way )*(?:too tight|less tight|looser|baggier)$|^(?:something |some )?(?:loose|looser|baggy|baggier)(?: ones?)?$/.test(q) && plan.some((t) => /\b(?:yoga|gym|work ?out|pilates|run|running|leg day|training)\b/i.test(t)) && own.some((i) => !i.away && /track|sweatpant|jogger/i.test(i.name))) return 'what should i wear to the gym, no leggings, no shorts';
    if (/^(?:a (?:bit|little) )?less$|^(?:tone it down|too much|that'?s too much|not that much)$/.test(q)) return 'more casual';
    if (/^(?:i'?m |im |i am )?(?:gonna |going to )?(?:wearing|wear) (?:it|this|that)(?: (?:today|now|tonight))?$/.test(q)) return 'wear this';
    const put = /^with (?:the |my |some )?([a-z]+)(?: instead)?$/.exec(q)?.[1];
    if (put && shapeWord(put)) return own.some((i) => meant(put, own)!.hit(i)) ? `with the ${put}` : `do i own ${put}`;
    // "What goes with my skirt", then "in the rain": still about the skirt.
    const about = mine[mine.length - 1]?.toLowerCase().replace(/[?!.]+$/, '');
    if (about && /\b(?:goes?|wear|pair|style)\b.*\bmy\b/.test(about) && /^(?:in|for) (?:the )?(?:rain|snow|cold|heat|winter|summer|spring|fall)$/.test(q)) return `${about} ${q}`;
    // Thin heels sink.
    if (/\b(?:on|in|across) (?:the )?(?:grass|gravel|sand|cobblestones?|lawn|garden|a field)\b/.test(q) && worn.some((i) => i.shape === 'heels') && own.some((i) => i.category === 'shoes' && i.shape !== 'heels')) return 'no heels';
    if (/^(?:what|which) (?:bag|purse|handbag)(?: (?:should|do|can|would) i (?:take|bring|carry|use|wear))?$/.test(q)) {
      const bag = own.find((i) => i.shape === 'bag' && !i.away);
      if (bag && !worn.some((i) => i.shape === 'bag')) return `with the ${bag.name.toLowerCase()}`;
    }
  }
  // "Is black ok?" a moment after a wedding or a funeral is about that day.
  const color = /^(?:is|can i wear|would|could i wear|what about|how about) (?:all )?(black|white)(?: be)?(?: (?:ok|okay|fine|allowed|too much|bad|rude|weird))?$/.exec(q)?.[1];
  const day = color ? [...mine].slice(-4).reverse().map((t) => /\b(wedding|funeral|interview)\b/i.exec(t)?.[1]).find(Boolean) : undefined;
  if (color && day) return `is ${color} ok at a ${day.toLowerCase()}`;
  return question;
}

const onScreen = (history: AssistantTurn[], lookup: (id: string) => Item | undefined) =>
  history[history.length - 1]?.role === 'assistant'
    ? history.slice(-6).reverse().find((t) => t.outfits?.length)?.outfits?.[0]?.itemIds.map(lookup).filter((i): i is Item => !!i)
    : undefined;

const PLACES: [RegExp, (i: Item) => boolean][] = [
  [/^(?:shoes?|sneakers|boots|on my feet)$/, (i) => i.category === 'shoes'],
  [/^(?:jacket|coat|layer|over it|outside)$/, (i) => i.category === 'outerwear'],
  [/^(?:tops?|shirt|sweater|under(?:neath)?|under it)$/, (i) => i.category === 'top'],
  [/^(?:pants|trousers|jeans|bottoms?|skirt|on the bottom)$/, (i) => i.category === 'bottom'],
  [/^dress$/, (i) => i.category === 'dress'],
  [/^bag$/, (i) => i.shape === 'bag'],
];

/** "What shoes were those?", "and on top?", "is it warm enough?": a plain answer about the outfit on screen. */
export function aboutLook(question: string, history: AssistantTurn[], lookup: (id: string) => Item | undefined): string | undefined {
  const q = question.toLowerCase().replace(/’/g, "'").replace(/[?!.]+$/, '').trim().replace(/^(?:(?:and|ok|okay|so|but|oh|wait) )+/, '');
  const worn = onScreen(history, lookup);
  if (!worn?.length) return undefined;
  const name = (i: Item) => i.name.toLowerCase();
  if (/^(?:on top|what(?:'?s| is| goes)? on top)$/.test(q)) {
    const top = worn.find((i) => i.category === 'top' || i.category === 'dress');
    const coat = worn.find((i) => i.category === 'outerwear');
    return top ? `Your ${name(top)}${coat ? `, with the ${name(coat)} over it` : ''}.` : undefined;
  }
  const what = /^(?:remind me |tell me |which |what )+(?:the )?([a-z]+)(?: (?:is|are|were|was) (?:that|those|these|this|they|it)(?: again)?| again)?$/.exec(q);
  if (what && /remind|again|\b(?:is|are|were|was)\b/.test(q)) {
    const at = PLACES.find(([re]) => re.test(what[1]))?.[1];
    const it = at && worn.find(at);
    if (it) return `Your ${name(it)}.`;
  }
  if (/^which ones?$/.test(q)) {
    const before = [...history].reverse().find((t) => t.role === 'user')?.content.toLowerCase() ?? '';
    const it = worn.find((i) => meant(before, [])?.hit(i));
    if (it) return `Your ${name(it)}.`;
  }
  if (/^(?:where(?:'?s| is| are| did) (?:it|that|this|they|those|these|the [a-z]+)(?: come)? from|(?:where )?(?:do|did) i (?:own|have) (?:that|this|it|those|these))$/.test(q)) return 'Your own closet, all of it. Tap a piece to open it.';
  const said = history.filter((t) => t.role === 'user').slice(-5).map((t) => t.content.toLowerCase()).join(' | ');
  if (/^(?:is it (?:ok|okay|fine|alright|bad) (?:to wear|if i wear)|can i (?:just )?wear|are|would) (?:my |dark |blue |black )*jeans(?: (?:ok|okay|fine|alright|bad|work|too casual))?$/.test(q)) {
    if (/\binterview\b/.test(said)) return 'For an office, no: trousers are safer, and a little too neat never hurts. For a café, a shop or a workshop, dark jeans with no holes are fine, with a proper shirt and clean shoes.';
    if (/\b(?:funeral|wake|memorial)\b/.test(said)) return 'Only if you have nothing else. Then plain black or very dark ones, with a dark top and dark shoes.';
    if (/\bwedding\b/.test(said)) return 'Not unless the invitation says casual. Dark trousers, a dress or a skirt are right almost anywhere.';
  }
  if (/^(?:(?:do|should|will) i (?:need|bring|take) |with )?(?:an? |my )?umbrella(?: too)?$/.test(q) && /\brain|\bstorm|\bpouring\b|\bwet\b/.test(said)) return 'Yes. A small folding one in your bag is enough, and it keeps the coat dry too.';
  if (/^what would you (?:change|do differently|swap)(?: about (?:it|this|that))?$/.test(q)) return 'The shoes. They change an outfit more than anything else does. Say “other shoes” and I’ll show you.';
  if (/^(?:is there )?(?:anything|what) else (?:should i |do i need to |i should |i need |to |can i )?(?:to )?(?:bring|pack|take|carry)(?: with me)?$/.test(q)) {
    if (/\b(?:camping|hik(?:e|ing)|backpacking)\b/.test(said)) return 'Spare socks, a warm hat, something dry to sleep in, and a rain layer that packs small. Skip cotton next to your skin if it’s cold: once wet, it stays wet.';
    if (/\b(?:beach|pool|lake|swim)/.test(said)) return 'Sunscreen, a hat, something dry to change into, and a bag for the wet things.';
    if (/\b(?:concert|festival|game|match|stadium)\b/.test(said)) return 'Earplugs, a small bag (many places have a size limit, so check), and a layer for the way home.';
    if (/\b(?:flight|plane|airport|flying)\b/.test(said)) return 'Warm socks, a big scarf that doubles as a blanket, and a spare top in your hand luggage.';
    if (/\b(?:wedding|graduation|party|shower)\b/.test(said)) return 'A layer for later, flat shoes if you’re in heels, and a stain wipe. Everyone forgets the stain wipe.';
  }
  if (/^(?:what if )?i (?:don'?t|dont|do not) (?:own|have) (?:that|it|this|those|these|any of (?:that|this|it|those|these))(?: (?:any ?more|though))?$/.test(q)) return 'Everything in that outfit comes from your closet. If you no longer have a piece, tap it and remove it, and I’ll stop using it.';
  if (/^(?:so |then )*what (?:do|should|can) i do(?: then| now| about it| instead)?$/.test(q)) return 'Go with that one. Press the top, clean the shoes and tuck in what tucks: that does more than a new piece would. If you want more to work with, ask me what to buy first.';
  if (/^(?:but )?i (?:don'?t|dont|do not) (?:own|have) (?:a |any |a real |a warm |a winter )?(?:coat|coats|jacket)$/.test(q) && !worn.some((i) => i.category === 'outerwear')) return 'Then wear your layers together: a thin top, the warmest thing you own over it, and a scarf and hat if you have them. A warm coat is the first thing I’d buy.';
  if (/^(?:is (?:it|this|that) warm enough|will (?:i|that|it|this) be (?:warm(?: enough)?|cold|too cold)|will i freeze)$/.test(q)) {
    const coat = worn.find((i) => i.category === 'outerwear');
    const knit = worn.some((i) => /sweater|knit|hoodie|cardigan|fleece|wool|puffer/i.test(i.name) && i.category === 'top');
    if (coat && knit) return `Down to around freezing, yes: the ${name(coat)} does most of it and the layer under it does the rest. Colder than that, say “warmer” and I’ll add to it.`;
    if (coat) return `For a mild day, yes. Under about 50 degrees I’d want a sweater under the ${name(coat)}: say “warmer” and I’ll swap it.`;
    return 'Only if it’s warm out or you’re staying inside. Say “warmer” and I’ll add a layer.';
  }
  return undefined;
}

/** "Go back to the first one": the earliest outfit since they last asked something new. */
export function firstShown(question: string, history: AssistantTurn[]): AssistantTurn | undefined {
  const q = question.toLowerCase().replace(/[?!.]+$/, '');
  if (!/^(?:ok |no |actually |wait |can (?:you|we) |let'?s )*(?:go(?:ing)? back(?: to (?:the )?(?:first|original|one before|previous|last)(?: one| outfit| look)?)?|back to (?:the )?(?:first|original|one before|previous|last)(?: one| outfit| look)?|(?:the )?(?:one before|previous one|original one|first one again)|undo(?: that)?|(?:i )?(?:liked|prefer(?:red)?) (?:the )?(?:first|original|previous|last|one before|old)(?: one)?(?: better| more)?|(?:the )?(?:first|original|previous|last|old) (?:one|outfit|look) (?:was|is|looked) (?:better|nicer|best|good)|(?:it was|that was) better before)$/.test(q)) return undefined;
  const shown = history.filter((t) => t.role === 'assistant' && t.outfits?.length);
  if (shown.length < 2) return undefined;
  return /\b(?:first|original)\b/.test(q) ? shown.slice(-5)[0] : shown[shown.length - 2];
}
