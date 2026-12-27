import type { Item, Shape } from '../types';
import { colorName, isNeutral } from './colors';
import { outfitKey, scoreOutfit } from './outfits';

/** A score's reason, the way you'd say it. `n` picks one of a few phrasings, the same one for the same outfit. */
const SAY: [RegExp, string[]][] = [
  [/^Cohesive smart/, ['It’s polished all the way through', 'It’s smart without trying too hard', 'It looks dressed up but not stiff', 'It works for the office and for dinner after']],
  [/^Cohesive formal/, ['It’s properly dressed up', 'Every piece is dressy enough']],
  [/^Cohesive sporty/, ['It’s easy to move in', 'Nothing in it gets in the way']],
  [/^Cohesive street/, ['It has some edge', 'It’s relaxed, with some edge']],
  [/^Cohesive casual/, ['It’s easy to wear all day', 'It’s relaxed without looking lazy', 'It’s simple in a good way', 'You won’t think about it once it’s on']],
  [/^Mostly (.+)/, ['It’s mostly $1']],
  [/^A touch of (.+)/, ['The $1 gives it some life', 'The bit of $1 is what people will notice']],
  [/^(Forest|Burgundy|Navy|Olive|Brown|Rust|Indigo|Teal|Sage)(?: green)? as the statement/i, ['The $1 is a quiet bit of color', 'Just enough color in the $1', 'The $1 stands in for black and looks softer', 'The $1 keeps it from being all neutrals']],
  [/^(.+) as the statement/, ['The $1 does the talking', 'All eyes go to the $1']],
  [/^Neutral palette/, ['The colors all go together', 'The colors are calm and easy to mix', 'Nothing in it fights for attention', 'You could swap any piece and it would still work']],
  [/^Matching (.+) leather/, ['The $1 leather matches', 'Matching $1 leather ties it together', 'The $1 leather shows up twice, on purpose', 'Two pieces in $1 leather is all the matching it needs', 'The $1 leather makes it look thought through']],
  [/^Shoes echo the (.+)/, ['The shoes pick up the color of the $1', 'The shoes match the $1']],
  [/^Shirt and tie/, ['The tie makes it look planned', 'The tie finishes it']],
  [/^One print: (.+)/, ['The $1 get to stand out', 'The $1 give it some character']],
  [/^Tonal/, ['It’s all shades of one color']],
  [/^Analogous/, ['The colors sit close to each other']],
  [/^Complementary/, ['The colors bring each other out']],
  [/^Layered/, ['It’s layered for the cold', 'Take a layer off inside and you still have an outfit', 'The layers do the warming, so nothing has to be bulky']],
  [/^Crisp/, ['The light and dark set each other off']],
];
export function plainly(reason: string, n = 0): string {
  const hit = SAY.find(([re]) => re.test(reason));
  if (!hit) return reason;
  const m = hit[0].exec(reason)!;
  const lines = hit[1].map((x) => x.replace('$1', (m[1] ?? '').toLowerCase().replace(/^(forest|sage)$/, '$1 green')));
  const fresh = lines.filter((x) => !told.includes(x.toLowerCase()));
  return (fresh.length ? fresh : lines)[n % (fresh.length || lines.length)];
}
/** The same outfit always gets the same words. */
export const pickOf = (ids: string) => [...ids].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

/** Plain nouns for the shapes a sentence can be about. */
const NOUN: Partial<Record<Shape, string>> = { tee: 'tee', shirt: 'shirt', blouse: 'blouse', knit: 'sweater', cardigan: 'cardigan', hoodie: 'hoodie', jacket: 'jacket', blazer: 'blazer', coat: 'coat', jeans: 'jeans', trousers: 'trousers', shorts: 'shorts', skirt: 'skirt', dress: 'dress', jumpsuit: 'jumpsuit', sneakers: 'sneakers', boots: 'boots', dressShoes: 'shoes', heels: 'heels', flats: 'flats', sandals: 'sandals' };
/** What people would call it: "loafers", not "shoes", when the name says so. */
const noun = (i: Item) => /\b(loafers|oxfords|brogues|derbies|chinos|leggings|joggers|trench|abaya|thobe|kaftan|polo|slip dress|sundress)\b/i.exec(i.name)?.[1].toLowerCase() ?? NOUN[i.shape] ?? i.name.toLowerCase();
const DARK = ['Black', 'Charcoal', 'Navy', 'Indigo', 'Brown', 'Forest', 'Burgundy'];
const LIGHT = ['White', 'Cream', 'Beige', 'Sky blue'];
const WARM = ['Camel', 'Tan', 'Beige', 'Cream', 'Brown', 'Rust'];
const COOL = ['Grey', 'Charcoal', 'Navy', 'Black', 'Indigo'];

/** What this conversation already said, so the same line isn't used twice. */
let told = '';
export const alreadySaid = (texts: string[]) => {
  told = texts.join(' ').toLowerCase();
};

/** One of these, and not one just used if there's another. The first unused one after `n`, so it stays varied. */
export const freshOf = (lines: string[], n: number) => {
  const left = lines.filter((x) => !told.includes(x.trim().toLowerCase()));
  return (left.length ? left : lines)[n % (left.length || lines.length)];
};
export const wasSaid = (line: string) => told.includes(line.toLowerCase());

/** Something true about these very pieces, the way a friend would point it out. */
export function remark(items: Item[]): string | undefined {
  const of = (c: Item['category']) => items.find((i) => i.category === c);
  const [layer, top, bottom, dress, shoes] = (['outerwear', 'top', 'bottom', 'dress', 'shoes'] as const).map(of);
  const hue = (i?: Item) => (i ? colorName(i.color) : '');
  const say: string[] = [];
  const trousers = bottom && (bottom.shape === 'jeans' || bottom.shape === 'trousers') ? bottom : undefined;
  if (trousers?.shape === 'jeans' && shoes) {
    if (shoes.shape === 'boots') say.push('The boots give the jeans some weight', 'Boots make the jeans look sharper', 'Turn the jeans up once so the boots show', 'Let the jeans sit just on top of the boots');
    if (shoes.shape === 'dressShoes' || shoes.shape === 'heels') say.push(`The ${noun(shoes)} dress up the jeans`);
  }
  if (trousers?.shape === 'trousers' && shoes?.shape === 'sneakers' && !trousers.styles.includes('sporty')) say.push(`The sneakers keep the ${noun(trousers)} relaxed`, `Let a little ankle show between the ${noun(trousers)} and the sneakers`);
  if (trousers && shoes && hue(trousers) === hue(shoes) && DARK.includes(hue(shoes))) say.push(`${hue(shoes)} ${noun(trousers)} into ${hue(shoes).toLowerCase()} ${noun(shoes)} makes one long line`);
  if (top && shoes && hue(top) === hue(shoes) && hue(top) !== hue(bottom)) say.push(`The ${hue(shoes).toLowerCase()} ${noun(shoes)} echo the ${noun(top)}`);
  if (top && bottom && LIGHT.includes(hue(top)) && DARK.includes(hue(bottom))) say.push('Light on top and dark below always works', `The ${hue(top).toLowerCase()} near your face wakes everything up`);
  if (layer && (top || dress)) {
    const under = (top ?? dress)!;
    if (layer.shape === 'coat' && WARM.includes(hue(layer)) && COOL.includes(hue(under))) say.push(`The ${noun(layer) === 'coat' ? `${hue(layer).toLowerCase()} coat` : noun(layer)} warms up the ${hue(under).toLowerCase()}`);
    if (layer.shape === 'coat' && under.shape === 'knit') say.push('A sweater under a coat is warm without looking bulky', 'Leave the coat open so the sweater shows', 'Inside, take the coat off and it still looks finished', 'The coat does the dressing up, the sweater does the warming');
    if (layer.shape === 'coat' && (under.shape === 'shirt' || under.shape === 'blouse')) say.push(`The ${noun(under)} collar inside the coat frames your face`, 'Button the coat halfway and let the collar show');
    if (layer.shape === 'coat' && under.category === 'dress') say.push('Close the coat when the hem peeks out below it, leave it open when it doesn’t');
    if (layer.shape === 'coat' && under.shape === 'tee') say.push('The coat makes a plain tee look like a plan', 'Tuck the front of the tee in and leave the coat open');
    if (layer.shape === 'coat' && under.shape === 'hoodie') say.push('The hoodie takes the stiffness out of the coat', 'Pull the hood out over the coat collar');
    if (layer.shape === 'blazer' && under.shape === 'tee') say.push('The tee loosens up the blazer');
    if (layer.shape === 'blazer' && bottom?.shape === 'jeans') say.push('The blazer does the dressing up, so the jeans can stay');
    if (/denim/i.test(layer.name) && layer.shape === 'jacket' && bottom && bottom.shape !== 'jeans') say.push(`The denim jacket keeps the ${noun(bottom)} easygoing`, 'Turn the jacket cuffs back once');
    if (/leather/i.test(layer.name) && dress) say.push(`The leather jacket toughens up the ${noun(dress)}`);
  }
  if (bottom && top && /satin|silk/i.test(bottom.name) && (top.shape === 'knit' || top.shape === 'cardigan')) say.push(`Soft knit against shiny satin is the best part`);
  if (dress && shoes) {
    if (shoes.shape === 'sneakers') say.push(`The sneakers make the ${noun(dress)} easy to walk in`);
    if (shoes.shape === 'boots') say.push(`The boots ground the ${noun(dress)}`);
    if (dress.shape === 'jumpsuit') say.push('One piece and you’re dressed', 'Add a belt if you want more shape');
  }
  const hues = [...new Set([layer, top, bottom, dress, shoes].filter((i): i is Item => !!i).map((i) => (i.shape === 'jeans' ? 'denim' : hue(i).toLowerCase())))];
  if (hues.length === 3 && items.every((i) => isNeutral(i.color) || i.shape === 'jeans')) say.push(`Just ${hues[0]}, ${hues[1]} and ${hues[2]}, so nothing competes`, `${hues[0][0].toUpperCase()}${hues[0].slice(1)}, ${hues[1]} and ${hues[2]} is a mix you can wear anywhere`);
  if (hues.length === 2) say.push(`Only ${hues[0]} and ${hues[1]}, which always looks planned`);
  const scarf = items.find((i) => /\bhijab|\bscarf\b/i.test(i.name));
  const partner = scarf && [top, dress, bottom, layer].find((i) => i && hue(i) === hue(scarf));
  if (scarf && partner) say.push(`The ${/hijab/i.test(scarf.name) ? 'hijab' : 'scarf'} picks up the ${noun(partner)}`);
  if (top?.shape === 'knit' && trousers?.shape === 'jeans') say.push('A good sweater and jeans never needs explaining', 'Push the sleeves up a little so it looks less stiff', 'Tuck just the front of the sweater in, so the waist shows');
  if (top?.shape === 'knit' && trousers?.shape === 'trousers') say.push(`A sweater with ${noun(trousers)} is dressed up without a blazer`);
  if (top?.shape === 'tee' && trousers?.shape === 'trousers') say.push(`Tuck the tee in and the ${noun(trousers)} do the rest`, 'A plain tee is what keeps this easy');
  if (top?.shape === 'tee' && trousers?.shape === 'jeans') say.push('A tee and jeans is all about the fit, so keep the shoulders neat', 'Roll the tee sleeves once if they feel long');
  if (top?.shape === 'shirt' && trousers?.shape === 'jeans') say.push('The shirt sharpens the jeans, the jeans relax the shirt', 'Roll the sleeves twice and leave the top button open');
  if ((top?.shape === 'shirt' || top?.shape === 'blouse') && !/polo|overshirt|flannel|linen/i.test(top.name) && trousers?.shape === 'trousers') say.push(`Tuck the ${noun(top)} in and it looks twice as sharp`, `${noun(top) === 'blouse' ? 'Tuck the blouse in loosely' : 'Leave the top button open'} and it stays easy`);
  // A tie and an open top button don't go together.
  if (items.some((i) => i.shape === 'tie')) for (let n = say.length - 1; n >= 0; n--) if (/top button/.test(say[n])) say.splice(n, 1);
  const fresh = say.filter((x) => !told.includes(x.toLowerCase()));
  if (!fresh.length) return undefined;
  if (fresh.length < say.length) return fresh[0];
  return say.length ? say[pickOf(outfitKey(items)) % say.length] : undefined;
}

/** The one thing worth saying about a look, most particular first. */
const TELLING = [/^Shirt and tie/, /^One print/, /as the statement/, /^A touch of/, /^Complementary|^Tonal|^Analogous/, /^Matching/];
const GENERAL = [/^Shoes echo/, /^Crisp/, /^Cohesive/, /^Neutral/];
export function caption(items: Item[]): string {
  // A card always says the same about the same outfit.
  told = '';
  const { reasons } = scoreOutfit(items);
  const n = pickOf(outfitKey(items));
  const first = (list: RegExp[]) => list.map((re) => reasons.find((r) => re.test(r))).find(Boolean);
  const found = first(TELLING);
  if (found) return plainly(found, n);
  const rest = first(GENERAL);
  return remark(items) ?? (rest ? plainly(rest, n) : 'A mix worth trying');
}
