import { SHAPES, type Item, type Shape } from '../types';
import { colorIn, notClothes, shapeIn, usualColor } from './names';
import { colorName } from './colors';
import { similarOwned } from './outfits';
import { seasonsFor, stylesFor } from './styles';

/** Reading "I own a white tee, blue jeans and black boots" as pieces for the closet. */

const TELLS = /^(?:(?:hi|hey|so|ok|okay|well|oh|and|also|yes|yeah)[ ,]+)*(?:(?:i|we)(?:'ve| have| also| just| recently| already| only)* (?:own|have|got|bought|ordered|picked up|thrifted)(?: got)?|i've got|(?:just |recently )+(?:got|bought|ordered|picked up|thrifted)|(?:my [a-z]+|someone|she|he|they|santa)(?: just)? (?:gave|got|bought|knitted|knit|made) me|my (?:closet|wardrobe) (?:has|is)|in my closet(?: i have)?[ ,]*|(?:please |can you |could you )?(?:add|put|hang))\b:? */;
/** The rest of these sentences is a plan or a question, not a list. */
const ASKS = /\?|\b(?:to|what|which|how|should|would|does|do i|can i|could i|wear|goes?|match|outfits?|looks?|want|need|today|tonight|tomorrow|weekend|on (?:it|my|the)|no|not|don't|never|nothing|only one|wedding|party(?! (?:dress|top|shoes|skirt|heels))|date|work(?! (?:boots|pants|shirt|jacket|trousers|shoes))|interview|stain|hole|too (?:big|small|tight)|wishlist)\b/;
const HUES = /^(?:(?:light|dark|off|navy|sky)[- ])?[a-z]+$/;
/** A guess for a piece whose color wasn't said. */
const USUAL: Partial<Record<Shape, string>> = { jeans: 'denim', jewelry: 'gold', sneakers: 'white', boots: 'brown', belt: 'brown', watch: 'brown', knit: 'grey', hoodie: 'grey', shirt: 'white' };

/** "2 pairs of blue jeans" is "blue jeans"; two of the same dress no better than one. */
const bare = (part: string) =>
  part
    .replace(/\([^)]*\)?/g, ' ')
    .replace(/\bblk\b/g, 'black')
    .replace(/\b(?:wht|whte)\b/g, 'white')
    .replace(/\b(?:gry|gra?ey)\b/g, 'grey')
    .replace(/\b(?:fav(?:e|ou?rite)?s?) /g, '')
    .replace(/ (?:x ?\d+|\d+ ?x|from (?:my |the )?[a-z' ]+|(?:that )?i (?:love|never wear))$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:and|also|plus|a|an|the|my|some|one|two|three|four|five|six|several|many|few|couple|lots?|bunch|of|\d+|new|pairs?|this|these|really|nice)\b\.? ?)+/, '')
    .replace(/ (?:to|in|into) (?:my|the) (?:closet|wardrobe)$/, '')
    .trim();

/** "White tee blue jeans black boots", said without commas: a new color after a finished piece starts the next one. */
const PLAIN = /\b(?:tees?|t-?shirts?|shirts?|jeans|pants|trousers|chinos|joggers|leggings|shorts|skirts?|dress|boots|shoes|sneakers|loafers|heels|sandals|hoodie|sweater|sweatshirt|cardigan|jacket|coat|blazer|belt|scarf|hat|cap|beanie|bag|tote)$/;
function apart(text: string): string[] {
  const words = text.split(' ');
  for (let i = 1; i < words.length - 1; i++) {
    const head = words.slice(0, i).join(' ');
    const tail = words.slice(i).join(' ');
    if (!PLAIN.test(head) || !(colorIn(words[i]) || /^(?:light|dark|bright|pale)$/.test(words[i])) || /\bdenim$/.test(tail)) continue;
    const next = shapeIn(tail);
    if (next && next !== shapeIn(head)) return [head, ...apart(tail)];
  }
  return [text];
}

/** "I have a photo in a hat", "a dress but it doesn't fit", "a black tie event": clothes in it, but not a piece. */
const STORY = /\b(?:but|same|wrong|every (?:size|colou?r)|too (?:many|much|big|small)|because|photo|picture|dress code)\b|\b(?:appointment|event|party|gala|fitting|interview|competition|recital|theme)(?: (?:today|tonight|tomorrow|on \w+|this \w+|next \w+))?$|\bas (?:him|her|you|them|my|the)\b|\bon(?: right now| now| today)?$|\bright now$/;
const IN = /\bin (?!a?n? ?size\b)([a-z]+)/;

/** "Yesterday", "from Zara", "for $40", "for Christmas from my wife": when and where they got it isn't its name. */
const GOT = /\b(?:got|bought|ordered|picked up|thrifted|gave|made|knit|knitted) *(?:me *)?$/;
const WHEN = /,? (?:yesterday|today|tonight|recently|online|on sale|secondhand|second hand|(?:last|this) (?:week|weekend|month|night|year|morning|summer|winter|fall|spring|\w+day)|the other day|(?:a|two|three|few|a few) (?:days?|weeks?|months?) ago|(?:for|under) (?:only |just |like |about )?[$£€]?\d+(?:\.\d\d)?(?: ?(?:bucks|dollars|euros|pounds))?|for (?:my birthday|christmas|xmas|eid|hanukkah)|(?:from|at) (?!home$|work$)(?:the |my |a )?[a-z&']+(?: [a-z&']+)?)$/;
const short = (rest: string, start: string) => {
  if (!GOT.test(start)) return rest;
  let out = rest;
  for (let n = 0; n < 4 && WHEN.test(out); n++) out = out.replace(WHEN, '');
  return shapeIn(out) ? out : rest;
};

/** The names said, or nothing when the sentence isn't a plain list of clothes. */
export function namesIn(question: string): string[] | undefined {
  const q = (question.includes('\n') ? lines(question).replace(/:, /, ' ') : question.toLowerCase()).replace(/’/g, "'").replace(/\s+/g, ' ').replace(/[.! ]+$/, '');
  const start = TELLS.exec(q);
  if (!start) return undefined;
  const rest = short(q.slice(start[0].length), start[0]).replace(/ (?:for|as) (?:my birthday|christmas|xmas|eid|hanukkah|a (?:gift|present))$/, '').replace(/ (?:to|in|into) (?:my|the) (?:closet|wardrobe)$/, '').replace(/ already$/, '');
  if (!rest || ASKS.test(rest) || STORY.test(rest)) return undefined;
  // "A sweater in navy" is a sweater; "a photo in a hat" isn't a hat.
  const inn = IN.exec(rest)?.[1];
  if (inn && !colorIn(inn) && !/^(?:light|dark|pale|bright|wool|cotton|linen|leather|suede|denim|cashmere|silk|velvet|satin|good|great|perfect)$/.test(inn)) return undefined;
  const names: string[] = [];
  let hue = '';
  for (const part of rest.split(/ *(?:,|;|\+|&|\band\b) */).map(bare).flatMap(apart).filter(Boolean)) {
    // "A black and white shirt": the first half is only a color.
    if (!shapeIn(part) && HUES.test(part) && colorIn(part) && !/\b(?:suit|tux(?:edo)?|set|tracksuit)$/.test(part)) {
      hue += `${part} and `;
      continue;
    }
    const name = hue + part;
    hue = '';
    // Every part has to be a piece, or this is some other story.
    if (name.split(' ').length > 7 || !(shapeIn(name) || notClothes(name) || /(?:^| )(?:suit|tux(?:edo)?|tracksuit|sweatsuit|co-?ords?(?: set)?|(?:matching|two[- ]piece|short|lounge) set)$/.test(name))) return undefined;
    // A suit is two pieces here.
    if (/(?:^| )(?:suit|tux(?:edo)?)$/.test(name) && !/(?:jump|swim|track|sweat|bathing) ?suit$/.test(name)) names.push(`${name} jacket`, name.replace(/(?:suit|tux(?:edo)?)$/, 'suit trousers'));
    else if (/(?:^| )(?:track|sweat) ?suit$/.test(name)) names.push(name.replace(/ ?suit$/, ' jacket').replace('sweat jacket', 'sweatshirt'), name.replace(/ ?suit$/, ' pants').replace('sweat pants', 'sweatpants'));
    // A matching set is a shirt with trousers, or with shorts.
    else if (/(?:^| )(?:co-?ords?(?: set)?|(?:matching|two[- ]piece|short|lounge) set)$/.test(name)) {
      const cloth = name.replace(/ ?(?:co-?ords?(?: set)?|(?:matching|two[- ]piece|short|lounge) set)$/, '');
      names.push(`${cloth} shirt`.trim(), `${cloth} ${/\bshort set$/.test(name) ? 'shorts' : 'trousers'}`.trim());
    }
    else if (/(?:shalwar|salwar) kameez$/.test(name)) names.push(name.replace(/(?:shalwar|salwar) kameez$/, 'kameez'), name.replace(/ kameez$/, ''));
    else names.push(name);
  }
  return names.length && !hue ? names : undefined;
}

/** A list typed or pasted as clothes: what each part is, and the parts that aren't clothes it knows. */
export function listIn(text: string): { names: string[]; unknown: string[] } {
  const names: string[] = [];
  const unknown: string[] = [];
  const whole = lines(text).replace(TELLS, '');
  for (const part of whole.split(/ *[,;+&] */)) {
    if (!part.trim()) continue;
    const found = namesIn(`i own ${part}`);
    if (found) names.push(...found);
    else unknown.push(part.trim());
  }
  return { names, unknown };
}
/** One per line, with or without dashes and numbers, is a list too. */
export const lines = (text: string) => text.trim().replace(/^(?:[-*•]|\d+[.)])\s*/gm, '').replace(/\s*\n+\s*/g, ', ').toLowerCase().replace(/’/g, "'");

/** One hanger holds one: "white tees" is hung as "white tee". Jeans, shoes and glasses stay as they are. */
const single = (name: string) =>
  name
    .replace(/\b(tee|t-?shirt|shirt|hoodie|sweater|sweatshirt|jumper|cardigan|jacket|coat|blazer|vest|top|polo|blouse|skirt|hat|cap|beanie|bag|tote|belt|tie|necklace|bracelet|ring)s$/i, '$1')
    .replace(/\b(dress|watch)es$/i, '$1')
    .replace(/\bscar(?:ve|f)s$/i, 'scarf');

export function pieceFrom(said: string, id: string, now = Date.now()): Item | undefined {
  const name = single(said);
  const shape = shapeIn(name);
  if (!shape) return undefined;
  const color = colorIn(name) ?? usualColor(name) ?? colorIn(USUAL[shape] ?? 'black')!;
  const seasons = seasonsFor(shape, name);
  return { id, name: name.charAt(0).toUpperCase() + name.slice(1), shape, category: SHAPES[shape].category, color, styles: stylesFor(shape, name), seasons, addedAt: now };
}

/** Is it in there already? "Blue jeans" are any blue jeans, and "boots" are any boots. */
function hangs(name: string, piece: Item, wardrobe: Item[]): boolean {
  if (piece.shape === 'jeans' && /\bblue\b/.test(name)) return wardrobe.some((i) => i.shape === 'jeans' && /denim|indigo|navy|blue/i.test(colorName(i.color)));
  if (colorIn(name)) return similarOwned(piece, wardrobe).length > 0;
  const word = name.split(' ').pop()!.replace(/s$/, '');
  return wardrobe.some((i) => i.name.toLowerCase().includes(word));
}

/** What was said, sorted into pieces to add, pieces already hanging, and things with no place. */
export function saidToOwn(question: string, wardrobe: Item[]): { add: string[]; have: string[]; other: string[]; guessed: string[] } | undefined {
  const names = namesIn(question);
  if (!names) return undefined;
  // "I just bought" is a new piece even when there's one like it.
  const fresh = /\b(?:bought|ordered|new|just got|just received|another|thrifted|picked up)\b|\bgot\b.*(?:[$£€]\d|\b(?:yesterday|today|last|from|at|on sale)\b)/i.test(question);
  const out = { add: [] as string[], have: [] as string[], other: [] as string[], guessed: [] as string[] };
  for (const name of names) {
    const piece = pieceFrom(name, 'said');
    if (!piece) out.other.push(name);
    else if (!fresh && hangs(name, piece, wardrobe)) out.have.push(name);
    else if (!out.add.includes(name)) {
      out.add.push(name);
      if (!colorIn(name) && piece.shape !== 'jeans') out.guessed.push(name);
    }
  }
  return out;
}
