import type { Item } from '../types';
import { SHAPES } from '../types';
import { colorName, hexToRgb, lab, pieceName } from './colors';
import type { Photo } from './image';
import { localAnswer, type AssistantContext, type AssistantTurn } from './assistant';
import { countOutfits, matchStats, plural, scoreOutfit, similarOwned, warmth } from './outfits';
import { DEFAULT_STYLES } from './styles';

/** Pieces recognized in a photo someone sent in the chat. They're looked at, not owned. */
export const isSeen = (id: string) => id.startsWith('seen-');

export const seenItem = (p: Photo, id: string): Item => {
  const shape = p.shapes?.[0] ?? 'tee';
  return { id: `seen-${id}`, image: p.dataUrl, color: p.color, shape, category: SHAPES[shape].category, name: pieceName(p.color, SHAPES[shape].label), styles: DEFAULT_STYLES[shape], seasons: ['spring', 'summer', 'fall', 'winter'], addedAt: Date.now() };
};

const PLURAL = /(jeans|trousers|shorts|shoes|sneakers|boots|heels|flats|sandals|loafers|glasses|gloves)$/;
const one = (i: Item) => {
  const n = i.name.toLowerCase();
  return PLURAL.test(n) ? n : `${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`;
};
const list = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);
const far = (a: string, b: string) => {
  const [p, q] = [lab(...hexToRgb(a)), lab(...hexToRgb(b))];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/** Answers a question about a photo on the phone itself, from what's recognized in it. */
export function photoAnswer(question: string, ctx: AssistantContext, seen: Item[]): AssistantTurn {
  const q = question.toLowerCase().replace(/’/g, "'");
  const base: AssistantTurn = { role: 'assistant', content: '', source: 'device', at: Date.now(), seen };
  const add = { type: 'addToCloset' as const, label: seen.length > 1 ? 'Add them to my closet' : 'Add to my closet' };
  const search = (text: string) => (ctx.canSearch ? [{ type: 'search' as const, label: 'Find it in stores', query: text }] : []);
  const by = new Map(seen.map((i) => [i.id, i]));
  // Your closet with the photo's pieces in it, first in line when a name fits several.
  const withThem: AssistantContext = { ...ctx, wardrobe: [...seen, ...ctx.wardrobe], lookup: (id) => by.get(id) ?? ctx.lookup(id) };
  const [it] = seen;
  const name = it.name.toLowerCase();
  const the = (s: string) => seen.reduce((t, i) => t.split(`your ${i.name.toLowerCase()}`).join(`the ${i.name.toLowerCase()}`).split(`Your ${i.name.toLowerCase()}`).join(`The ${i.name.toLowerCase()}`), s);
  const buying = /\b(?:buy|worth|purchase|should i (?:get|keep|return)|do i need|good deal|cop)\b/.test(q);

  if (seen.length > 1) {
    const what = `I see ${list(seen.map(one))}. `;
    // Two of the same kind: a choice between them.
    if (new Set(seen.map((i) => i.category)).size < seen.length) {
      if (!ctx.wardrobe.length || !/\b(?:which|better|or|pick|choose|buy|get)\b/.test(q)) return { ...base, content: `${what}Add them and I’ll put outfits together.`, actions: [add] };
      const best = [...seen].map((i) => ({ i, n: matchStats(i, ctx.wardrobe).outfits })).sort((a, b) => b.n - a.n)[0];
      return { ...base, content: `${what}I’d go with the ${best.i.name.toLowerCase()}${best.n ? `: it makes ${countOutfits(best.n, 'outfit')} with what you own` : ''}.`, outfits: ways(best.i, withThem), actions: [add] };
    }
    const { score } = scoreOutfit(seen);
    const rated = localAnswer(`rate ${seen.map((i) => i.name.toLowerCase()).join(', ')}`, withThem);
    const whole = rated.outfits?.[0]?.itemIds ?? [];
    if (/outfit|works|mix/i.test(rated.content) && seen.every((i) => whole.includes(i.id))) return { ...base, content: what + the(rated.content), outfits: rated.outfits, actions: [add] };
    return { ...base, content: `${what}${score >= 0.8 ? 'Good outfit. I wouldn’t change a thing.' : score >= 0.65 ? 'It works together.' : 'Not the strongest mix. Change one piece and keep the rest quiet.'}`, actions: [add] };
  }

  const what = `Looks like ${one(it)}. `;
  if (/\b(?:find|similar|cheaper|dupe|alternatives?|where (?:can|do|could|to)|who (?:makes|sells))\b|\b(?:something|anything|one) like (?:this|it|that)\b/.test(q) && ctx.shopNudges !== false && question !== FIND) {
    const near = ctx.shop.filter((i) => i.shape === it.shape).sort((a, b) => far(a.color, it.color) - far(b.color, it.color)).slice(0, 2);
    if (near.length || ctx.canSearch)
      return { ...base, content: `${what}${near.length ? (near.length > 1 ? 'These are the closest in Shop.' : 'This is the closest in Shop.') : 'I’ll look in stores.'}`, picks: near.map((i) => ({ itemId: i.id, reason: 'From Shop' })), actions: [...search(name), add] };
  }
  if (/\b(?:add|put|save|hang)\b.*\b(?:closet|wardrobe)\b|\b(?:i (?:just )?(?:bought|got|own|have)|this is mine)\b/.test(q) && !/\bwear\b|\bgo(?:es)? with\b/.test(q)) return { ...base, content: `${what}Tap below and it’s in your closet.`, actions: [add] };
  if (ctx.wardrobe.length < 2) return { ...base, content: `${what}Add a few of your clothes and I’ll tell you what it goes with.`, actions: [add] };

  const { outfits: n, partners: pieces } = matchStats(it, ctx.wardrobe);
  if (/\bwhat colou?r\b/.test(q)) return { ...base, content: `It reads as ${colorName(it.color).toLowerCase()} in the photo. Light can shift that a little, so trust your eyes in daylight.`, actions: [add] };
  // Washing, sizing, trends: the answer isn't an outfit.
  if (/\b(?:wash|clean|iron|dry|dryer|stain\w*|spill\w*|shrink|shrunk|store|size|sizing|fit|fits|in style|trend\w*|outdated|return|fabric|material|made of)\b/.test(q)) {
    if (/\b(?:fabric|material|made of)\b/.test(q)) return { ...base, content: `${what}A photo can’t tell me the fabric. The label inside the side seam or collar can.`, actions: [add] };
    if (/\breturn\b/.test(q)) return { ...base, content: `${n >= 3 ? `I’d keep it if it fits well: it makes ${countOutfits(n, 'outfit')} with what you own.` : 'I’d return it. It doesn’t go with much you own.'} The store’s receipt says how long you have.`, actions: [add] };
    const a = localAnswer(question.replace(/\b(?:this|it|these|that|those|them)\b/i, `my ${name}`), withThem);
    if (!a.outfits?.length && !/beyond me/.test(a.content)) return { ...a, content: the(a.content), seen };
  }
  if (buying) {
    const twin = similarOwned(it, ctx.wardrobe)[0];
    const say = twin ? `You already own something close: your ${twin.name.toLowerCase()}. I’d skip it unless that one is worn out.` : n >= 3 ? `Yes, if you like it. It goes with ${plural(pieces, 'piece')} you own and makes ${countOutfits(n, 'new outfit')}.` : n ? `Only if you love it: it makes just ${countOutfits(n, 'outfit')} with what you own.` : 'I’d leave it. It doesn’t go with much you own.';
    return { ...base, content: what + say, outfits: twin ? undefined : ways(it, withThem), actions: [...search(name), add] };
  }
  if (/\bwarm enough\b|\b(?:for|in) (?:the )?(?:winter|snow|summer|heat)\b/.test(q)) {
    const cold = !/\b(?:summer|heat)\b/.test(q);
    const warm = warmth([it]);
    const say = it.category === 'accessory' ? '' : cold ? (warm >= 3 ? 'Yes, with a sweater under it.' : it.category === 'outerwear' ? 'Only with a thick sweater under it.' : 'Not by itself. Put a coat or a warm layer over it.') : warm >= 3 ? 'Too warm for that. Keep it for the cold months.' : 'Yes, that’s light enough.';
    if (say) return { ...base, content: what + say, actions: [add] };
  }
  // "Can I wear this to a wedding?" is the same question with the piece's name in it.
  if (/\b(?:this|it|these|that|those|them)\b/.test(q) && /\b(?:to|for|in|at|today|tonight|tomorrow|formal|casual|warm|cold)\b/.test(q) && question !== FIND) {
    const a = localAnswer(question.replace(/\b(?:this|it|these|that|those|them)\b/i, `my ${name}`), withThem);
    // Nothing said about the piece and it isn't in the outfits: ask again with it as the starting point.
    const skipped = a.outfits?.length && !a.content.toLowerCase().includes(name) && !a.outfits.some((o) => o.itemIds.includes(it.id));
    const b = skipped ? localAnswer(`what goes with my ${name} ${/\b(?:to|for|at|in)\b.*$/.exec(q)?.[0] ?? ''}`, withThem) : a;
    if (b.outfits?.length) return { ...base, content: what + the(b.content), outfits: b.outfits, actions: [add] };
  }
  const looks = ways(it, withThem);
  if (!looks?.length) return { ...base, content: `${what}It’s hard to match with what you own.`, actions: [...search(name), add] };
  return { ...base, content: `${what}${looks.length > 1 ? 'Here’s how I’d wear it with your clothes.' : 'I’d wear it like this.'}`, outfits: looks, actions: [...(question === FIND ? search(name) : []), add] };
}

/** The next question after a photo: "can I wear it to a wedding?", "something warmer". Undefined when it's about something else. */
export function photoFollowUp(question: string, ctx: AssistantContext, history: AssistantTurn[]): AssistantTurn | undefined {
  const last = history[history.length - 1];
  const seen = last?.seen;
  if (!seen?.length) return undefined;
  const q = question.toLowerCase();
  // "And for a wedding?" is still about the piece in the photo.
  if (/^(?:and |ok |so )*(?:(?:what|how) about )?(?:for|to|at) (?!my\b)/.test(q)) return photoFollowUp(`can i wear it ${q.replace(/^(?:and |ok |so )*(?:(?:what|how) about )?/, '')}`, ctx, history);
  const about = /\b(?:this|it|that|these|them|those)\b/.test(q) || seen.some((i) => q.includes(i.name.toLowerCase()));
  if (about && !/\b(?:thanks?|thank you|love|save|keep|like it|weather|raining|make|swap|change)\b/.test(q)) {
    const a = photoAnswer(question, ctx, seen);
    return { ...a, content: a.content.replace(/^(?:Looks like|I see) [^.]+\. /, '') };
  }
  const by = new Map(seen.map((i) => [i.id, i]));
  const ask = (others: Item[]) => {
    const a = localAnswer(question, { ...ctx, wardrobe: [...seen, ...others], lookup: (id) => by.get(id) ?? ctx.lookup(id) }, undefined, history);
    return { ...a, outfits: a.outfits?.filter((o) => seen.length > 1 || o.itemIds.includes(seen[0].id)) };
  };
  let a = ask(ctx.wardrobe);
  // Changed the piece itself away: change what's around it instead.
  if (!a.outfits?.length) a = ask(ctx.wardrobe.filter((i) => i.category !== seen[0].category));
  const changes = q.split(/\s+/).length <= 6 && !/\b(?:my|should i wear|do i wear|plan|pack)\b/.test(q);
  return changes && a.outfits?.length ? { ...a, seen, actions: undefined } : undefined;
}

/** What's asked when a photo is sent without a word. */
export const FIND = 'What is this, and how would I wear it?';

const ways = (i: Item, ctx: AssistantContext) => localAnswer(`what goes with my ${i.name.toLowerCase()}`, ctx).outfits?.filter((o) => o.itemIds.includes(i.id)).slice(0, 3);
