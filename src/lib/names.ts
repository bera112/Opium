import type { Shape } from '../types';
import { PALETTE } from './colors';
import { familyOf } from './words';

/** Reading what a piece is, and its color, from the name people give it. */

/** What each kind is called in names. The last word usually says what it is, so the latest match wins. */
const CALLED: [RegExp, Shape][] = [
  [/\bt-?shirts?\b|\btees?\b|\btank\b|\bcami(?:sole)?s?\b|\bhenleys?\b|\bcrop(?:ped)? tops?\b|\btube tops?\b|\bhalter tops?\b|\bbodysuits?\b|\bjerseys?\b|\bsports bras?\b|\b(?:v|crew|scoop)[- ]necks?\b|\bwife ?beaters?\b|\bmuscle tees?\b/g, 'tee'],
  [/(?<!t-)(?<!t)\bshirts?\b|\bpolos?\b|\boxford\b(?! shoes?)|\bflannels?\b|\bkurtas?\b|\bguayaberas?\b|\bbutton[- ]?(?:down|up)\b|\bdashikis?\b|\bkameez\b/g, 'shirt'],
  [/\bblouses?\b|\btunics?\b|\bcorsets?\b|\bbustiers?\b/g, 'blouse'],
  [/\bsweaters?\b|\bjumpers?\b|\bpullovers?\b|\bcrewnecks?\b|\b(?:turtle|mock|roll|polo) ?-?necks?\b|\bzip[- ]?ups?\b|\bknits?\b|\b(?:quarter|half|1\/4|1\/2)[- ]zips?\b|\b(?:sweater|knit(?:ted)?) vests?\b/g, 'knit'],
  [/\bcardigans?\b|\bcardis?\b|\bkimonos?\b|\bshrugs?\b|\bboleros?\b/g, 'cardigan'],
  [/\bhoodies?\b|\bsweatshirts?\b/g, 'hoodie'],
  [/(?<!suit )(?<!tux )(?<!tuxedo )\bjackets?\b|\bfleeces?\b|\bshackets?\b|\bgilets?\b|\banoraks?\b|\bbombers?\b|\bpuffers?\b|\bparkas?\b|\bovershirts?\b|\bwindbreakers?\b|(?<!sweater )(?<!knit )(?<!knitted )\bvests?\b|\bwaistcoats?\b|\bsherpas?\b|\bnuptses?\b|\bletterm[ae]n\b|\bharringtons?\b/g, 'jacket'],
  [/\bblazers?\b|\bsuit jackets?\b|\bsport coats?\b|\btux(?:edo)? jackets?\b|\btux(?:edos?)?\b|\bsherwanis?\b/g, 'blazer'],
  [/(?<!sport )\bcoats?\b|\b(?:pea|rain|top)[- ]?coats?\b|\btrench(?:es)?\b|\bovercoats?\b|\bponchos?\b|(?<!\bthe )\bcapes?\b(?! (?:town|cod|verde|may))/g, 'coat'],
  [/\bjeans?\b(?! jacket)|\blevi'?s\b|\b50[15]s?\b/g, 'jeans'],
  [/\btrousers?\b|\bpants?\b|\bchinos?\b|\bslacks\b|\bjoggers?\b|\bleggings?\b|\bsweatpants\b|\bcargos?\b|\bsweats\b|\bkhakis\b|\bcord(?:uroy)?s\b|\bculottes\b|\bpalazzos?\b|\bcapris?\b|\btights\b|\b(?:shalwar|salwar)s?\b(?! kameez)|\bflares\b|\bdickies\b(?: 874s?)?/g, 'trousers'],
  [/\bshorts\b|\bjorts\b|\blederhosen\b|\b(?:swim(?:ming)? )?trunks\b/g, 'shorts'],
  [/\bskirts?\b|\bskorts?\b|\bkilts?\b|\bsarongs?\b/g, 'skirt'],
  [/\bdress(?:es)?\b(?! (?:shoes?|shirts?|pants?))|(?<!(?:graduation|grad|cap and|hospital) )\bgowns?\b|\bsun ?dress(?:es)?\b|\babayas?\b|\bkaftans?\b|\bcaftans?\b|\bthobes?\b|\bthawbs?\b|\bjubbas?\b|\bsar(?:i|ee)s?\b|\bjilba{1,2}bs?\b|\blehengas?\b|\blbd\b|\bagbadas?\b|\bboubous?\b|\bcheongsams?\b|\bqipaos?\b|\bhanboks?\b|\bao dai\b/g, 'dress'],
  [/\bjumpsuits?\b|\brompers?\b|\boveralls?\b|\bdungarees\b|\bcatsuits?\b|\bunitards?\b|\bcoveralls?\b|\bboiler ?suits?\b/g, 'jumpsuit'],
  [/\bsneakers?\b|\btrainers?\b|\brunners?\b|\brunning shoes?\b|\b(?:tennis|gym|basketball) shoes?\b|\bconverse\b|\bchucks?\b|\bchuck taylors?\b|\bvans\b|\baf-?1s?\b|\bair (?:force|max|jordan)(?: ones?)?(?: \d+)?s?\b|\bjordans?\b(?: \d+s?)?|\b(?:nike )?dunks?\b|\bnew balances?\b(?: \d+s?)?|\byeezys?\b|\bsambas?\b|\bgazelles?\b|\bstan smiths?\b|\bhokas?\b|\basics\b|\bkicks\b|\bhigh[- ]tops?\b|\bcleats\b/g, 'sneakers'],
  [/\bboots?\b|\bbooties?\b|\btimberlands?\b|\btimbs?\b|\b(?:doc|dr\.?) martens?\b|\bdocs\b|\buggs?\b|\bchukkas?\b|\bwellies\b/g, 'boots'],
  [/\bloafers?\b|\bdress shoes?\b|\boxford shoes?\b|\boxfords\b|\bmoccasins?\b|\bmonk straps?\b|\bbrogues?\b|\bderb(?:y|ies)\b|\b(?:boat|deck|driving) shoes?\b|\bsperrys?\b/g, 'dressShoes'],
  [/\bheels?\b|\bpumps?\b|\bstilettos?\b|\bwedges?\b|\bslingbacks?\b|\bplatforms\b|\bkitten heels?\b/g, 'heels'],
  [/\bflats\b|\bballerinas?\b|\bmules?\b|\bmary janes?\b|\bespadrilles?\b|\bballet shoes?\b|\bclogs?\b/g, 'flats'],
  [/\bsandals?\b|\bslides\b|\bflip[- ]flops?\b|\bbirkenstocks?\b|\bbirks?\b|\bcrocs?\b|\bsliders\b/g, 'sandals'],
  [/\bbags?\b|\btotes?\b|\bbackpacks?\b|\bpurses?\b|\bclutch(?:es)?\b|\bhandbags?\b|\bcrossbody\b|\bsatchels?\b|\bduffels?\b|\bfanny packs?\b|\bbriefcases?\b|\blongchamps?\b/g, 'bag'],
  [/\bcaps?\b|\bhats?\b|\bsnapbacks?\b|\bvisors?\b|\bfedoras?\b/g, 'cap'],
  [/\bbeanies?\b|\bberets?\b|\bkufis?\b|\bturbans?\b|\bbalaclavas?\b|\bski masks?\b|\bdu-?rags?\b|\bear ?muffs?\b|\btoques?\b/g, 'beanie'],
  [/\bscar(?:f|ves)\b|\bhijabs?\b|\bshawls?\b|\bpashminas?\b|\bbandanas?\b|\bkeffiyehs?\b|\bkhimars?\b|\bniqabs?\b|\bdupattas?\b|\bshemaghs?\b|\bg?hutras?\b|\bghutras?\b|\bhead ?scar(?:f|ves)\b/g, 'scarf'],
  [/\bbelts?\b/g, 'belt'],
  [/\b(?:neck|bow|bolo) ?ties?\b|\bties?\b(?![- ]?dye| ?(?:clip|bar|pin))|\bcravats?\b/g, 'tie'],
  [/\bsun ?glasses\b|\bshades\b|\beye ?glasses\b|\bglasses\b|\bray[- ]?bans?\b|\baviators?\b|\bwayfarers?\b/g, 'sunglasses'],
  [/\bwatch(?:es)?\b|\brolex\b|\bg[- ]?shock\b|\bcasio\b/g, 'watch'],
  [/\bnecklaces?\b|\btie ?(?:clip|bar|pin)s?\b|\bbracelets?\b|\bbangles?\b|\bear ?rings?\b|\brings?\b|\bjewel(?:le)?ry\b|\bpendants?\b|\bchokers?\b|\bchains?\b|\bhoops\b|\bpearls\b|\bbrooch(?:es)?\b|\banklets?\b|\bcuff ?links?\b|\bstuds\b/g, 'jewelry'],
  [/\bgloves?\b|\bmittens?\b/g, 'gloves'],
];

export function shapeIn(name: string): Shape | undefined {
  const text = name.toLowerCase();
  let best: { at: number; shape: Shape } | undefined;
  for (const [re, shape] of CALLED) for (const m of text.matchAll(re)) if (!best || m.index + m[0].length > best.at) best = { at: m.index + m[0].length, shape };
  // Nothing more exact: "teal top", "black denim".
  return best?.shape ?? (/\btops?\b/.test(text) ? 'tee' : /\bdenim\b/.test(text) ? 'jeans' : undefined);
}

/** Things people own that Hanger has no place for yet, so the form can say so. */
export const notClothes = (name: string): string | undefined =>
  shapeIn(name) ? undefined : /\b(socks?|pocket squares?|umbrella|perfume|underwear|bras?|boxers|bikini|swimsuit|pajamas|pyjamas|robe|slippers|wallet|suspenders|scrubs|headband|shapewear|lingerie)\b/.exec(name.toLowerCase())?.[1];

/** Shop words for colors, as the palette knows them. */
const SHADES: [RegExp, string][] = [
  [/\boff[- ]white\b|\bivory\b|\becru\b|\beggshell\b/, 'cream'], [/\bnude\b|\bsand\b|\bstone\b|\boatmeal\b|\btaupe\b|\bkhakis?\b/, 'beige'],
  [/\bwine\b(?: red)?|\bmaroon\b|\boxblood\b|\bbordeaux\b/, 'burgundy'], [/\bcoral\b/, 'terracotta'], [/\bblush\b|\brose\b|\bpeach\b|\bfuchsia\b|\bmagenta\b/, 'pink'],
  [/\blilac\b|\bviolet\b|\blight purple\b/, 'lavender'], [/\bplum\b|\beggplant\b/, 'purple'], [/\bgold\b|\bgolden\b(?! goose)/, 'mustard'], [/\bsilver\b|\blight gr[ae]y\b/, 'grey'], [/\bdark gr[ae]y\b/, 'charcoal'],
  [/\bmint\b|\blight green\b/, 'sage'], [/\bemerald\b/, 'green'], [/\bdark green\b|\bhunter green\b/, 'forest'], [/\bturquoise\b|\baqua\b/, 'teal'],
  [/\b(?:light|pale|faded) blue (?=(?:[a-z-]+ )*(?:jeans?|denim|jacket)\b)/, 'light denim'],
  [/\b(?:light|baby|pale|powder) blue\b/, 'sky blue'], [/\b(?:royal|electric) blue\b/, 'cobalt'], [/\b(?:dark|midnight) blue\b/, 'navy'], [/\blight[- ]wash\b/, 'light denim'], [/\bdark[- ]wash\b/, 'indigo'],
  [/\bchocolate\b|\bespresso\b/, 'brown'], [/\bcognac\b/, 'tan'], [/\blemon\b/, 'yellow'],
  [/\bbone\b/, 'cream'], [/\bchampagne\b/, 'beige'], [/\bslate\b/, 'charcoal'], [/\bmocha\b|\bcoffee\b|\btan leather\b/, 'brown'], [/\b(?:acid|stone|bleach)[- ]?wash(?:ed)?\b/, 'light denim'],
];

const COLORS = PALETTE.map((p) => p.name.toLowerCase()).sort((a, b) => b.length - a.length);

/** No color said, but some things nearly always come in one: a straw hat isn't black. */
const MADE: [RegExp, string][] = [
  [/\bstraw\b|\braffia\b|\bwicker\b|\bpanama\b|\bespadrilles?\b|\btrench\b|\bsafari\b|\bchinos?\b/, 'beige'],
  [/\bpearls?\b|\bfisherman\b|\baran\b|\bpuka\b|\bcable[- ]?knit\b|\blinen (?:shirt|trousers|pants)\b/, 'cream'],
  [/\bwedding (?:dress|gown)\b|\bbridal\b/, 'white'],
  [/\b(?:leopard|cheetah)\b|\bshearling\b|\bteddy (?:coat|jacket)\b/, 'tan'],
  [/\bcamo(?:uflage)?\b|\bbarbour\b|\bwax(?:ed)? jacket\b|\barmy\b|\bcargos?\b|\bparka\b/, 'olive'],
  [/\bcorduroys?\b|\bcords\b|\btweed\b|\bbirkenstocks?\b|\bbirks\b|\b(?:boat|deck) shoes?\b|\bsperrys?\b|\bcowboy\b|\bsuede\b/, 'brown'],
  [/\bdocs\b|\b(?:doc|dr\.?) martens?\b|\bcombat\b|\bchelsea\b|\brain boots\b/, 'black'],
  [/\bjorts\b|\boveralls?\b|\bdungarees\b|\btrucker jacket\b/, 'denim'],
  [/\bchore (?:coat|jacket)\b|\bsailor\b|\bpeacoat\b|\bpea coat\b|\bswim ?trunks?\b|\bboard ?shorts\b|\bbreton\b/, 'navy'],
  [/\bflannel\b|\bkilt\b|\btartan\b|\blumberjack\b/, 'red'],
  [/\bgym shorts\b|\bsweat ?pants\b|\bjoggers\b/, 'grey'],
];
export const usualColor = (name: string): string | undefined => {
  const hit = MADE.find(([re]) => re.test(name.toLowerCase()));
  return hit && PALETTE.find((p) => p.name.toLowerCase() === hit[1])?.hex;
};

/** The hex of the first color named, if any. */
export function colorIn(name: string): string | undefined {
  const text = name.toLowerCase().replace(/\bgray\b/g, 'grey');
  const hits = [...COLORS, 'blue', 'green', 'purple', 'yellow', 'orange'].flatMap((c) => {
    const at = text.search(new RegExp(`\\b${c}\\b`));
    return at < 0 ? [] : [{ at, c }];
  });
  for (const [re, c] of SHADES) {
    const at = text.search(re);
    if (at >= 0) hits.push({ at, c });
  }
  // "Light denim" and "sky blue" win over the plain word inside them.
  const first = hits.sort((a, b) => a.at - b.at || Number(COLORS.includes(b.c)) - Number(COLORS.includes(a.c)) || b.c.length - a.c.length)[0];
  if (!first) return undefined;
  // A plain "blue" is a different blue on jeans than on a shirt.
  if (first.c === 'blue') {
    const kind = shapeIn(text);
    const usual = kind === 'jeans' || /\bdenim\b/.test(text) ? 'Denim' : kind === 'shirt' || kind === 'blouse' ? 'Sky blue' : kind === 'tee' || kind === 'dress' ? 'Cobalt' : 'Navy';
    return PALETTE.find((p) => p.name === usual)!.hex;
  }
  if (first.c === 'light denim' || first.c === 'denim') return PALETTE.find((p) => p.name.toLowerCase() === first.c)!.hex;
  const palette = COLORS.includes(first.c) ? first.c : first.c === 'green' ? 'forest' : familyOf(first.c)?.[0].toLowerCase();
  return PALETTE.find((p) => p.name.toLowerCase() === palette)?.hex;
}
