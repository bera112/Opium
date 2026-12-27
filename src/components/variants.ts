import type { Shape } from '../types';
import { DRAWINGS, type Drawing, type Part } from './drawings';

/**
 * The kinds within a kind. A tank top, a polo and a tee are all "tee or shirt" to the stylist,
 * but nobody would draw them the same, so the name picks the drawing.
 */
const D = DRAWINGS;
const without = (d: Drawing, drop: number[]): Part[] => d.parts.filter((_, n) => !drop.includes(n));
const [shortSleeve] = D.tee.parts;
const SHORT_SEAMS = D.tee.seams!.slice(0, 2);

const TANK = 'M36.4 12 Q36.4 25 30 32 Q33.4 52 31.5 88 Q50 91 68.5 88 Q66.6 52 70 32 Q63.6 25 63.6 12 L58.4 12 Q58.4 28 50 28.6 Q41.6 28 41.6 12 Z';
const tank: Drawing = {
  parts: [{ d: 'M41.6 12 Q43 18.6 50 19 Q57 18.6 58.4 12 L58.4 22 Q56 28.4 50 28.6 Q44 28.4 41.6 22 Z', tone: -0.2, flat: true }, { d: TANK }],
  seams: ['M37.9 12.4 Q38 25.6 31.4 33', 'M62.1 12.4 Q62 25.6 68.6 33', 'M40.2 12.4 Q40.2 29.4 50 30 Q59.8 29.4 59.8 12.4', 'M31.8 85.4 Q50 88.4 68.2 85.4'],
  folds: ['M37 40 Q42 54 39 78', 'M63 40 Q58 54 61 78'],
};
/** Thin straps are looped over the hook together, the way they stay on in a real closet. */
const cami: Drawing = {
  parts: [
    { d: 'M50 4 Q44 14 38.4 28 L40.2 29 Q45 16 50 6 Z', both: true, tone: -0.05, flat: true },
    { d: 'M38 27 Q44 26 50 33 Q56 26 62 27 Q65 33 69 37 Q66.4 56 69 88 Q50 91.4 31 88 Q33.6 56 31 37 Q35 33 38 27 Z' },
  ],
  seams: ['M38.4 28.8 Q44 28 50 35 Q56 28 61.6 28.8'],
  folds: ['M42 40 Q40 62 38 86', 'M50 40 Q50 64 49 88', 'M58 40 Q60 62 62 86'],
};
const polo: Drawing = {
  parts: [shortSleeve, D.tee.parts[1], { ...D.shirt.parts[3] }, { d: 'M47.4 19 L52.6 19 L52.6 41 L47.4 41 Z', tone: 0.03, flat: true }, D.shirt.parts[5]],
  seams: [...SHORT_SEAMS, 'M47.4 41 L52.6 41', 'M31.8 85.4 Q50 88.4 68.2 85.4'],
  folds: D.tee.folds,
  buttons: [[50, 25], [50, 34]],
};
const shortShirt: Drawing = { ...D.shirt, parts: [shortSleeve, ...without(D.shirt, [0, 1])], seams: [...SHORT_SEAMS, ...(D.shirt.seams ?? [])], folds: D.tee.folds };
const turtleneck: Drawing = {
  ...D.knit,
  parts: [...without(D.knit, [3, 4]), { d: 'M39.4 4.4 Q50 2.4 60.6 4.4 L62.6 14 Q50 20.4 37.4 14 Z', tone: -0.04 }],
  seams: [...D.knit.seams!, 'M38.4 9.4 Q50 13 61.6 9.4', 'M44 4 L43.4 16', 'M50 3.6 L50 17.4', 'M56 4 L56.6 16'],
};
const vneck: Part[] = [
  { d: 'M38 12.5 Q50 15 62 12.5 L50 34 Z', tone: -0.18, flat: true },
  { d: 'M38 12.5 L50 34 L62 12.5 L64.6 13.4 L50 38.6 L35.4 13.4 Z', tone: -0.07, flat: true },
];
const knitVest: Drawing = { parts: [D.knit.parts[2], ...vneck, D.knit.parts[5]], seams: ['M31.8 17 Q35.4 28 33.6 42', 'M68.2 17 Q64.6 28 66.4 42'], folds: D.knit.folds!.slice(0, 2) };
const vest: Drawing = { ...D.jacket, parts: without(D.jacket, [0, 1, 5]), seams: ['M50.7 20 L50.7 84.6', 'M49.3 20 L49.3 84.6', 'M36 58 L41 67', 'M64 58 L59 67', 'M31.4 18 Q34.6 32 32.8 46', 'M68.6 18 Q65.4 32 67.2 46'], folds: D.jacket.folds!.slice(0, 2), buttons: [] };
/** Only a jean jacket has chest pockets and buttons; every other one closes with a zip. */
const zipped: Drawing = { ...D.jacket, parts: without(D.jacket, [5]), seams: ['M50.7 20 L50.7 84.6', 'M49.3 20 L49.3 84.6', 'M36 58 L41 67', 'M64 58 L59 67'], buttons: [] };

const slim = 'M34 8 Q50 10 66 8 Q69.6 24 67.6 46 Q64.4 72 62.6 95 Q58 96 54.4 95 Q54.6 60 50 34 Q45.4 60 45.6 95 Q42 96 37.4 95 Q35.6 72 32.4 46 Q30.4 24 34 8 Z';
const slimBand = 'M34 8 Q50 10 66 8 L67 14 Q50 16 33 14 Z';
const leggings: Drawing = { parts: [{ d: slim }, { d: slimBand, tone: 0.05, flat: true }], folds: ['M42 40 Q39 62 41 92', 'M58 40 Q61 62 59 92'] };
const skinny: Drawing = { ...D.jeans, parts: [{ d: slim }, { d: slimBand, tone: 0.035, flat: true }], seams: ['M32 24 Q39 24 41 15', 'M68 24 Q61 24 59 15', 'M50 15 L50 34', 'M37.4 92.6 Q42 93.6 45.6 92.6', 'M54.4 92.6 Q58 93.6 62.6 92.6'], faded: ['M39 32 Q40 52 40 74', 'M61 32 Q60 52 60 74'] };
const wideLeg = 'M35 8 Q50 10 65 8 Q70 28 78 94 Q66 96.6 53 94.6 Q53 60 50 34 Q47 60 47 94.6 Q34 96.6 22 94 Q30 28 35 8 Z';
const wideBand = 'M35 8 Q50 10 65 8 L66.2 13 Q50 15 33.8 13 Z';
const wide: Drawing = { parts: [{ d: wideLeg }, { d: wideBand, tone: -0.05, flat: true }], seams: ['M50 14 L50 34', 'M34 25 L39 14.4', 'M66 25 L61 14.4'], folds: ['M43 18 Q38 54 33 93', 'M57 18 Q62 54 67 93', 'M47 38 Q43 66 42 94', 'M53 38 Q57 66 58 94'] };
const wideJeans: Drawing = { ...D.jeans, parts: [{ d: wideLeg }, { d: wideBand, tone: 0.035, flat: true }], seams: ['M33 24 Q40 24 41.6 14.6', 'M67 24 Q60 24 58.4 14.6', 'M50 14.4 L50 34', 'M22.4 91.4 Q34 94 47 92', 'M53 92 Q66 94 77.6 91.4'], faded: ['M38 32 Q36 54 34 78', 'M62 32 Q64 54 66 78'] };
const joggers: Drawing = {
  parts: [{ d: 'M31.5 8 Q50 10 68.5 8 Q72.6 24 71 48 Q70 72 65 88 Q60 90 55.4 88 Q54.6 60 50 36 Q45.4 60 44.6 88 Q40 90 35 88 Q30 72 29 48 Q27.4 24 31.5 8 Z' }, { d: 'M31.5 8 Q50 10 68.5 8 L69.4 14 Q50 16 30.6 14 Z', tone: -0.06, flat: true }, { d: 'M34.6 87 Q40 89 45 87 L44.2 95 Q40 96.4 36 95 Z', both: true, tone: -0.07, flat: true }],
  seams: ['M50 15 L50 36', 'M47.6 13 Q46 20 46.6 25', 'M52.4 13 Q54 20 53.4 25', 'M31 27 L35.4 15.4', 'M69 27 L64.6 15.4'],
  folds: ['M42 34 Q38 62 40 86', 'M58 34 Q62 62 60 86', 'M49 38 Q44 42 37 43', 'M51 38 Q56 42 63 43'],
};
const cargo: Drawing = { ...D.trousers, seams: [...D.trousers.seams!.slice(0, 3), 'M29.6 46 L39 46.6 L39 62 L30 61.4 Z', 'M70.4 46 L61 46.6 L61 62 L70 61.4 Z', 'M29.8 50.4 L39 51', 'M70.2 50.4 L61 51'] };

const slip: Drawing = {
  parts: [{ d: 'M50 1 Q44.6 9 39 20 L40.6 21 Q45.4 11 50 3 Z', both: true, tone: -0.05, flat: true }, { d: 'M38.8 19 Q44.6 18.4 50 25 Q55.4 18.4 61.2 19 Q64 25 66.4 28 Q63 42 66 58 Q69 78 69.4 94 Q50 97.4 30.6 94 Q31 78 34 58 Q37 42 33.6 28 Q36 25 38.8 19 Z' }],
  seams: ['M39 20.6 Q44.6 20.4 50 27 Q55.4 20.4 61 20.6'],
  folds: ['M43 32 Q41 62 37 92', 'M50 34 Q49 64 48 94', 'M57 32 Q59 62 63 92'],
};
const maxi: Drawing = {
  parts: [{ d: 'M40.6 4 L43 4 Q50 18 57 4 L59.4 4 Q59.6 14.6 63 19 Q60 25 59.6 30.6 Q67 60 73 95 Q50 99 27 95 Q33 60 40.4 30.6 Q40 25 37 19 Q40.4 14.6 40.6 4 Z' }, { d: 'M40.4 29.6 Q50 31.6 59.6 29.6 L60.4 32.6 Q50 34.6 39.6 32.6 Z', tone: -0.06, flat: true }],
  folds: ['M45 36 Q40 66 36 96', 'M50 36 Q49 68 48 97', 'M55 36 Q60 66 64 96', 'M42 36 Q35 64 30 94', 'M58 36 Q65 64 70 94'],
};
/** Long sleeves on a dress: shirt dresses, sweater dresses, abayas. */
const sleeved: Drawing = { ...maxi, parts: [{ d: 'M41 6 Q34 8 32 16 Q27 36 23 54 Q26 57 30.6 56.4 Q35 42 39.6 31 Z', both: true, tone: -0.02 }, { d: 'M41 5 Q50 8 59 5 Q64.6 7 66.4 13 Q61 23 60 33 Q67 62 73 95 Q50 99 27 95 Q33 62 40 33 Q39 23 33.6 13 Q35.4 7 41 5 Z' }, { d: 'M41 5 Q50 8 59 5 Q50 15 41 5 Z', tone: -0.18, flat: true }] };
const pencil: Drawing = { parts: [{ d: 'M37 10 Q50 12 63 10 Q70 30 69 52 Q67 76 65.4 92 Q50 95 34.6 92 Q33 76 31 52 Q30 30 37 10 Z' }, { d: 'M37 10 Q50 12 63 10 L64.4 15.6 Q50 17.8 35.6 15.6 Z', tone: -0.05, flat: true }], folds: ['M43 22 Q39 56 41 90', 'M57 22 Q61 56 59 90'] };
const longSkirt: Drawing = { parts: [{ d: 'M39 6 Q50 8 61 6 Q69 46 77 92 Q50 99 23 92 Q31 46 39 6 Z' }, { d: 'M39 6 Q50 8 61 6 L62 10.6 Q50 12.6 38 10.6 Z', tone: -0.05, flat: true }], folds: ['M44 14 Q38 54 33 93', 'M48 14 Q46 56 44 95', 'M52 14 Q54 56 56 95', 'M56 14 Q62 54 67 93'] };
const pleated: Drawing = { ...D.skirt, seams: ['M40 20.4 L27 85', 'M44 21 L36 87', 'M48 21.4 L45.4 88', 'M52 21.4 L54.6 88', 'M56 21 L64 87', 'M60 20.4 L73 85'] };

const tall: Drawing = {
  parts: [{ d: 'M27 8 Q39 11 53 8 Q54 30 50.6 48 Q51 60 55 64 Q66 69 77 71 Q87 73.4 87 82 L87 87 L27 87 Q31 66 28 48 Q25.4 28 27 8 Z' }, { d: 'M27 8 Q39 11 53 8 L53.2 12 Q39 15 26.8 12 Z', tone: -0.08, flat: true }, { d: 'M26 85.6 L87.6 85.6 Q88.4 89 87 91 L46 91 L44.8 95 L26 95 Q25 90 26 85.6 Z', fill: '#2b211c' }],
  folds: ['M35 18 Q35 44 38 66', 'M44 56 Q38 62 31 63', 'M54 66 Q50 74 53 82'],
};
/** Chelsea and ankle boots pull on: no laces, a stretch panel at the side. */
const chelsea: Drawing = { ...D.boots, parts: [...D.boots.parts.slice(1, 3), D.boots.parts[5], { d: 'M34 29.6 Q38 31 42.6 30.4 Q43.4 44 42 54.4 Q38 55.6 35.6 53 Q36 40 34 29.6 Z', tone: -0.14, flat: true }], seams: ['M25.6 70 Q56 71.6 88.6 70'] };

const backpack: Drawing = {
  parts: [{ d: 'M42 14 Q42 6 50 6 Q58 6 58 14 L55 14 Q55 9 50 9 Q45 9 45 14 Z', tone: -0.1, flat: true }, { d: 'M50 12 Q78 12 78 38 L80 84 Q79 91 72 91.4 L28 91.4 Q21 91 20 84 L22 38 Q22 12 50 12 Z' }, { d: 'M29 56 Q50 59 71 56 L72.4 82 Q71 85.6 67 86 L33 86 Q29 85.6 27.6 82 Z', tone: 0.04 }],
  seams: ['M24 40 Q50 46 76 40', 'M30 62.6 Q50 65.6 70 62.6', 'M50 43.6 L50 48'],
  folds: ['M30 24 Q27 40 27 54', 'M70 24 Q73 40 73 54'],
};
const clutch: Drawing = { parts: [{ d: 'M12 36 Q50 38 88 36 L90 74 Q50 77 10 74 Z' }, { d: 'M12 36 Q50 38 88 36 L87 48 Q52 60 50 60 Q48 60 13 48 Z', tone: 0.05 }], seams: ['M12.4 70.6 Q50 73.6 87.6 70.6'], buttons: [[50, 56.4]] };
/** Fedoras, bucket and straw hats: a crown with a brim all the way around. */
const brimmed: Drawing = { parts: [{ d: 'M7 66 Q26 58 50 58 Q74 58 93 66 Q90 73.6 50 75 Q10 73.6 7 66 Z' }, { d: 'M27 64 Q28 34 38 31 Q50 36 62 31 Q72 34 73 64 Q50 70 27 64 Z', tone: 0.02 }, { d: 'M27.4 56 Q50 62 72.6 56 L73 64 Q50 70 27 64 Z', tone: -0.2, flat: true }], folds: ['M50 36 Q49 46 50 56'] };

const ring = (cx: number, cy: number, out: number, wide: number) => `M${cx} ${cy - out} A${out} ${out} 0 1 1 ${cx - 0.01} ${cy - out} Z M${cx} ${cy - out + wide} A${out - wide} ${out - wide} 0 1 1 ${cx - 0.01} ${cy - out + wide} Z`;
const hoops: Drawing = { span: 190, parts: [{ d: ring(28, 56, 20, 4), both: true }, { d: 'M27 30 L29 30 L29 38 L27 38 Z', both: true, tone: -0.1, flat: true }] };
const oneRing: Drawing = { span: 170, parts: [{ d: ring(50, 62, 26, 5) }, { d: 'M50 20 L60 28 L50 40 L40 28 Z', fill: '#e6f1f2' }] };
const bracelet: Drawing = { span: 150, parts: [{ d: 'M50 34 A40 22 0 1 1 49.99 34 Z M50 39 A35 16 0 1 1 49.99 39 Z' }] };
const bowTie: Drawing = { span: 130, parts: [{ d: 'M46 44 Q24 30 10 34 Q14 50 10 66 Q24 70 46 56 Z', both: true }, { d: 'M44 42 Q50 40 56 42 L56 58 Q50 60 44 58 Z', tone: 0.05 }], folds: ['M44 49 Q32 46 22 48', 'M56 49 Q68 46 78 48'] };

/** First match wins. */
const KINDS: Partial<Record<Shape, [RegExp, Drawing][]>> = {
  tee: [[/\bcami|\btube|\bhalter|\bbustier/, cami], [/\btank\b|\bsleeveless\b|\bsports? bra|\bsinglet/, tank], [/\blong[- ]sleeve|\bthermal\b/, { ...D.knit, parts: without(D.knit, [5]) }]],
  shirt: [[/\bpolo/, polo], [/\bshort[- ]sleeve|\bcamp\b|\bhawaiian\b|\bbowling\b|\bcuban\b|\bguayabera/, shortShirt]],
  blouse: [[/\bcami|\bcorset|\bbustier|\bhalter/, cami]],
  knit: [[/\b(?:turtle|roll|polo|mock)[- ]?neck/, turtleneck], [/\bvest\b/, knitVest], [/\bv[- ]?neck/, { ...D.knit, parts: [...without(D.knit, [3, 4]), ...vneck] }]],
  jacket: [[/\bvest\b|\bgilet/, vest], [/^(?!.*\b(?:denim|jean|trucker)\b)/, zipped]],
  jeans: [[/\bskinny\b|\bslim\b|\bjeggings?\b/, skinny], [/\bwide\b|\bbaggy\b|\bflared?\b|\bbell\b|\bbootcut\b/, wideJeans]],
  trousers: [[/\blegging|\btights\b|\bskinny\b|\bcycling\b/, leggings], [/\bjogger|\bsweat|\btrack\b/, joggers], [/\bcargo/, cargo], [/\bwide\b|\bpalazzo|\bculotte|\bflared?\b|\bbaggy\b/, wide]],
  skirt: [[/\bpencil\b/, pencil], [/\bpleat|\btennis\b/, pleated], [/\bmaxi\b|\bmidi\b|\blong\b|\bslip\b|\bsatin\b/, longSkirt]],
  dress: [[/\babaya|\bkaftan|\bcaftan|\bthobe|\bthawb|\bjubba|\bsweater\b|\bknit\b|\blong[- ]sleeve|\bshirt ?dress/, sleeved], [/\bslip\b|\bsatin\b|\bsilk\b|\bbodycon\b/, slip], [/\bmaxi\b|\bmidi\b|\bgown|\blong\b|\bevening\b/, maxi]],
  boots: [[/\bknee|\btall\b|\bover[- ]the[- ]knee|\briding\b|\bwelling|\brain ?boots?/, tall], [/\bchelsea|\bankle|\bugg/, chelsea]],
  bag: [[/\bbackpack|\brucksack/, backpack], [/\bclutch|\bpouch\b|\bwallet\b/, clutch]],
  jewelry: [[/ear ?ring|\bhoop|\bstud/, hoops], [/bracelet|bangle|\bcuff|anklet/, bracelet], [/\brings?\b/, oneRing]],
  tie: [[/\bbow/, bowTie]],
  cap: [[/\bfedora|\bbucket\b|\bstraw\b|\bsun ?hat|\bpanama\b|\bcowboy\b|\bwide[- ]brim|^(?!.*\bcap\b).*\bhat\b/, brimmed]],
};

export function drawingOf(shape: Shape, name: string): Drawing {
  const n = name.toLowerCase();
  return KINDS[shape]?.find(([re]) => re.test(n))?.[1] ?? DRAWINGS[shape];
}
