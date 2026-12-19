import type { Item, SavedOutfit, Signal, Style } from '../types';
import { SHAPES } from '../types';
import { colorName } from './colors';
import { NotConfigured, post } from './ai';
import { requireAiConsent } from './consent';
import { currentSeason, dayKey, generateOutfits } from './outfits';
import { capability, dataUrlToBlob, IS_ARTIFACT } from './platform';
import { learnTaste, recommend, wants, type RecPick } from './recommend';

/**
 * Hanger's assistant: one conversation that can see your whole closet, knows your taste
 * (from the on-device recommender) and can act: dress you, try things on, plan days,
 * log what you wore, save pieces, and search stores for you.
 *
 * With Claude available (the artifact, or a server with ANTHROPIC_API_KEY) it answers
 * anything. Without it, a smaller on-device brain still handles the common asks.
 */

export type AssistantAction =
  | { type: 'tryOn'; label: string; itemIds: string[] }
  | { type: 'wear'; label: string; itemIds: string[] }
  | { type: 'plan'; label: string; day: string; itemIds: string[] }
  | { type: 'search'; label: string; query: string }
  | { type: 'addToCloset'; label: string }
  | { type: 'go'; label: string; to: 'closet' | 'outfits' | 'shop' | 'planner' | 'pack' | 'style' | 'finds' };

export interface AssistantTurn {
  role: 'user' | 'assistant';
  content: string;
  /** Small preview of a photo you sent (kept with the conversation). */
  image?: string;
  outfits?: { title: string; itemIds: string[] }[];
  picks?: { itemId: string; reason: string }[];
  actions?: AssistantAction[];
  followUps?: string[];
  /** Store search results shown under this answer. */
  results?: Item[];
  source?: 'ai' | 'device';
  at?: number;
}

export interface AssistantContext {
  wardrobe: Item[];
  /** Everything you could buy: shop ideas, live finds, daily picks. */
  shop: Item[];
  wishlist: Item[];
  saved: SavedOutfit[];
  signals: Signal[];
  plans: Record<string, string[]>;
  wearLog: { day: string; itemIds: string[] }[];
  styleName?: string;
  lookup: (id: string) => Item | undefined;
  /** Store search is possible (server with web search). */
  canSearch: boolean;
  maxPrice?: number;
}

export const ASSISTANT_RULES = `You are Hanger, a personal AI stylist that lives in someone's clothing app. You can see their whole closet, what they wore lately, what they plan to wear, what they save, and a ranked list of pieces to buy that Hanger's recommender picked for their taste.

How to answer:
- Be warm, sharp and brief: 1-4 short sentences. Name their actual pieces. No emojis.
- When they ask what to wear, give complete outfits using only closet ids: a top and bottom (or a dress or jumpsuit), shoes, and optionally outerwear and one accessory. Never two pieces of one category. Skip pieces marked away (in the wash). Prefer pieces they haven't worn in a while and that suit the season.
- When buying is relevant, recommend from the "shop" list by id, using its "why" when it fits. Never invent shop ids. At most 3.
- If they send a photo: say what the piece is, how it would work with their closet, and suggest outfits with it. If it is something they want to buy, add a "search" action to find it in stores. If it looks like their own piece, add an "addToCloset" action.
- Offer useful next steps as actions (buttons the person taps): "tryOn" (itemIds), "wear" (log as worn today, itemIds), "plan" (day YYYY-MM-DD, itemIds), "search" (query, words to search stores for${''}), "addToCloset", "go" (to: closet, outfits, shop, planner, pack, style or finds). Give each a short label like "Try it on" or "Plan for Friday". 0-3 actions.
- Add 2-3 short followUps: natural next questions they might tap.

Reply with only one JSON object:
{"reply": "...", "outfits": [{"title": "short", "itemIds": ["closet ids"]}], "picks": [{"itemId": "shop id", "reason": "one sentence"}], "actions": [{"type": "tryOn|wear|plan|search|addToCloset|go", "label": "...", "itemIds": [], "day": "", "query": "", "to": ""}], "followUps": ["..."]}
Use empty arrays when there is nothing to show.`;

const daysAgo = (t?: number) => (t ? Math.round((Date.now() - t) / 86400000) : undefined);

/** The recommender's view, shared by the assistant and the For you strip. */
export function shopPicks(ctx: Pick<AssistantContext, 'wardrobe' | 'shop' | 'saved' | 'signals' | 'lookup' | 'maxPrice'>, limit = 24): RecPick[] {
  const taste = learnTaste(ctx.wardrobe, ctx.saved, ctx.signals, ctx.lookup);
  return recommend(ctx.shop, ctx.wardrobe, taste, { limit, maxPrice: ctx.maxPrice });
}

function contextFor(ctx: AssistantContext) {
  const taste = learnTaste(ctx.wardrobe, ctx.saved, ctx.signals, ctx.lookup);
  const picks = recommend(ctx.shop, ctx.wardrobe, taste, { limit: 24, maxPrice: ctx.maxPrice });
  const today = new Date();
  const next7 = Array.from({ length: 7 }, (_, n) => {
    const d = new Date(today);
    d.setDate(d.getDate() + n);
    return dayKey(d);
  });
  return {
    today: `${today.toLocaleDateString('en-US', { weekday: 'long' })} ${dayKey(today)}`,
    season: currentSeason(),
    style: ctx.styleName,
    taste: { styles: taste.topStyles, colors: taste.topColors, types: taste.topShapes.map((s) => SHAPES[s].label), worthHuntingFor: wants(ctx.wardrobe, taste) },
    closet: ctx.wardrobe.map((i) => ({
      id: i.id,
      name: i.name,
      type: SHAPES[i.shape].label,
      category: i.category,
      color: colorName(i.color),
      styles: i.styles,
      seasons: i.seasons,
      worn: i.worn ?? 0,
      lastWornDaysAgo: daysAgo(i.lastWorn),
      away: i.away || undefined,
    })),
    wornLately: ctx.wearLog.slice(0, 7).map((e) => ({ day: e.day, ids: e.itemIds })),
    planned: Object.fromEntries(next7.filter((d) => ctx.plans[d]?.length).map((d) => [d, ctx.plans[d]])),
    wishlist: ctx.wishlist.map((i) => i.name),
    shop: picks.map((p) => ({
      id: p.item.id,
      name: p.item.name,
      type: SHAPES[p.item.shape].label,
      color: colorName(p.item.color),
      store: p.item.store,
      price: p.item.price,
      newOutfits: p.outfits,
      why: p.reasons.join('; '),
    })),
    canSearchStores: ctx.canSearch,
  };
}

interface SampleFn {
  json: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown>;
  limits: () => Promise<{ images?: { maxCount: number } }>;
}

export async function askAssistant(ctx: AssistantContext, history: AssistantTurn[], photo?: string): Promise<AssistantTurn> {
  await requireAiConsent();
  const data = contextFor(ctx);
  const messages = history.slice(-12).map((t) => ({ role: t.role, content: t.content || (t.image ? '(sent a photo)' : '') }));
  let raw: Record<string, unknown>;
  if (IS_ARTIFACT) {
    const sample = await capability<SampleFn>('sample');
    if (!sample) throw new NotConfigured('Claude isn’t available in this view.');
    const canSee = !!photo && !!(await sample.limits().catch(() => null))?.images;
    const system = `${ASSISTANT_RULES}\n\nTheir data:\n${JSON.stringify(data)}`;
    try {
      raw = (await sample.json([{ role: 'user', content: system }, ...messages], {
        modelTier: 'default',
        cache: false,
        ...(canSee ? { images: [dataUrlToBlob(photo!)] } : {}),
      })) as Record<string, unknown>;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'not_granted' || code === 'sampling_disabled') throw new NotConfigured('This page isn’t allowed to use Claude.');
      if (code === 'rate_limited') throw new Error('Claude is busy or your usage limit was reached. Try again in a little while.');
      throw new Error('I couldn’t answer that one. Try again.');
    }
  } else {
    raw = await post('/api/chat', { context: data, messages, photo });
  }
  return clean(raw, ctx);
}

/** Keep only real ids and well-formed actions, whatever the model sent. */
export function clean(raw: Record<string, unknown>, ctx: AssistantContext): AssistantTurn {
  const own = new Set(ctx.wardrobe.map((i) => i.id));
  const shop = new Set(ctx.shop.map((i) => i.id));
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const ids = (v: unknown) => arr<string>(v).map(String).filter((id) => own.has(id) || shop.has(id));
  const actions: AssistantAction[] = [];
  for (const a of arr<Record<string, unknown>>(raw.actions)) {
    const label = String(a.label ?? '').slice(0, 40);
    if (!label) continue;
    if (a.type === 'tryOn' || a.type === 'wear') {
      const itemIds = ids(a.itemIds).filter((id) => a.type === 'tryOn' || own.has(id));
      if (itemIds.length) actions.push({ type: a.type, label, itemIds });
    } else if (a.type === 'plan' && /^\d{4}-\d{2}-\d{2}$/.test(String(a.day))) {
      const itemIds = ids(a.itemIds).filter((id) => own.has(id));
      if (itemIds.length) actions.push({ type: 'plan', label, day: String(a.day), itemIds });
    } else if (a.type === 'search' && String(a.query ?? '').trim() && ctx.canSearch) {
      actions.push({ type: 'search', label, query: String(a.query).slice(0, 120) });
    } else if (a.type === 'addToCloset') actions.push({ type: 'addToCloset', label });
    else if (a.type === 'go' && ['closet', 'outfits', 'shop', 'planner', 'pack', 'style', 'finds'].includes(String(a.to))) {
      actions.push({ type: 'go', label, to: a.to as Extract<AssistantAction, { type: 'go' }>['to'] });
    }
  }
  return {
    role: 'assistant',
    content: String(raw.reply ?? '').trim() || 'Here’s what I’d do.',
    outfits: arr<{ title?: unknown; itemIds?: unknown }>(raw.outfits)
      .map((o) => ({ title: String(o.title ?? ''), itemIds: arr<string>(o.itemIds).filter((id) => own.has(id)) }))
      .filter((o) => o.itemIds.length >= 2)
      .slice(0, 3),
    picks: arr<{ itemId?: unknown; reason?: unknown }>(raw.picks)
      .map((p) => ({ itemId: String(p.itemId ?? ''), reason: String(p.reason ?? '') }))
      .filter((p) => shop.has(p.itemId) && !own.has(p.itemId))
      .slice(0, 3),
    actions: actions.slice(0, 4),
    followUps: arr<string>(raw.followUps).map(String).filter(Boolean).slice(0, 3),
    source: 'ai',
    at: Date.now(),
  };
}

// ---------- On-device brain (no AI connection) ----------

const OCCASIONS: [RegExp, Style][] = [
  [/wedding|formal|interview|gala|funeral|black tie/, 'formal'],
  [/work|office|meeting|presentation|smart|dinner|date|restaurant|party|brunch/, 'smart'],
  [/gym|run|sport|hike|workout|yoga|active/, 'sporty'],
  [/street|concert|festival|skate/, 'street'],
];

const weekdayIn = (q: string): string | undefined => {
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const d = new Date();
  if (/tomorrow/.test(q)) {
    d.setDate(d.getDate() + 1);
    return dayKey(d);
  }
  const n = names.findIndex((w) => q.includes(w));
  if (n < 0) return undefined;
  d.setDate(d.getDate() + ((n - d.getDay() + 7) % 7 || 7));
  return dayKey(d);
};

export function localAnswer(question: string, ctx: AssistantContext, photo?: string): AssistantTurn {
  const q = question.toLowerCase();
  const pool = ctx.wardrobe.filter((i) => !i.away);
  const base: AssistantTurn = { role: 'assistant', content: '', source: 'device', at: Date.now() };

  if (photo) {
    return {
      ...base,
      content: 'Nice photo. I can’t look at photos without my AI connection, but I can add it to your closet and style it from there.',
      actions: [{ type: 'addToCloset', label: 'Add to my closet' }, ...(ctx.canSearch ? [{ type: 'search' as const, label: 'Find it in stores', query: question || 'this piece' }] : [])],
      followUps: ['What should I wear today?', 'What should I buy next?'],
    };
  }

  if (/pack|trip|travel|holiday|vacation/.test(q)) {
    return { ...base, content: 'Let’s pack light: tell the packing planner how many days and what you’ll be doing, and it’ll pick a capsule from your closet.', actions: [{ type: 'go', label: 'Open the packing planner', to: 'pack' }], followUps: ['Plan my week', 'What should I wear today?'] };
  }

  if (/week|plan/.test(q) && !/wear.*today/.test(q)) {
    const looks = generateOutfits(pool, { season: currentSeason(), limit: 5, seed: Date.now() % 997 });
    const days = looks.map((_, n) => {
      const d = new Date();
      d.setDate(d.getDate() + n + 1);
      return dayKey(d);
    });
    return {
      ...base,
      content: looks.length ? `Here’s a week from your closet, with nothing repeated two days running. Tap a look to plan it.` : 'Add a few tops, bottoms and shoes and I’ll plan your week.',
      outfits: looks.map((o, n) => ({ title: new Date(days[n]).toLocaleDateString('en-US', { weekday: 'long' }), itemIds: o.items.map((i) => i.id) })).slice(0, 3),
      actions: looks.slice(0, 3).map((o, n) => ({ type: 'plan' as const, label: `Plan ${new Date(days[n]).toLocaleDateString('en-US', { weekday: 'short' })}`, day: days[n], itemIds: o.items.map((i) => i.id) })),
      followUps: ['What should I buy next?', 'What haven’t I worn in a while?'],
    };
  }

  if (/buy|shop|need|recommend|missing|get next|add to my|new piece|gift/.test(q)) {
    const picks = shopPicks(ctx, 3);
    return {
      ...base,
      content: picks.length
        ? `Based on what you wear and save, these would add the most. The ${picks[0].item.name.toLowerCase()} alone would add ${picks[0].outfits} new outfits.`
        : 'You’re in good shape: nothing in the shop beats what you already own right now.',
      picks: picks.map((p) => ({ itemId: p.item.id, reason: p.reasons.join('. ') })),
      actions: ctx.canSearch ? [{ type: 'search', label: 'Search stores for more', query: picks[0] ? `${colorName(picks[0].item.color)} ${SHAPES[picks[0].item.shape].label}` : 'wardrobe basics' }] : [{ type: 'go', label: 'See all ideas', to: 'shop' }],
      followUps: ['What should I wear today?', 'Plan my week'],
    };
  }

  if (/haven.?t worn|forgot|neglect|never wear|least/.test(q)) {
    const old = [...pool].sort((a, b) => (a.lastWorn ?? 0) - (b.lastWorn ?? 0) || (a.worn ?? 0) - (b.worn ?? 0)).slice(0, 1)[0];
    const look = old ? generateOutfits(pool, { lock: [old], limit: 1 })[0] : undefined;
    return {
      ...base,
      content: old ? `Your ${old.name.toLowerCase()} hasn’t had much love. Here’s an easy way to wear it.` : 'Add some clothes first.',
      outfits: look ? [{ title: `Bring back the ${old!.name.toLowerCase()}`, itemIds: look.items.map((i) => i.id) }] : [],
      actions: look ? [{ type: 'tryOn', label: 'Try it on', itemIds: look.items.map((i) => i.id) }] : [],
      followUps: ['What should I buy next?', 'Plan my week'],
    };
  }

  const occasion = OCCASIONS.find(([re]) => re.test(q))?.[1];
  if (occasion || /wear|outfit|dress|look|today|tonight|tomorrow|style me/.test(q)) {
    const looks = generateOutfits(pool, { occasion: occasion ?? 'any', season: currentSeason(), limit: 3, seed: Date.now() % 997 });
    const fallback = looks.length ? looks : generateOutfits(pool, { occasion: occasion ?? 'any', limit: 3 });
    const day = weekdayIn(q);
    const first = fallback[0]?.items.map((i) => i.id) ?? [];
    return {
      ...base,
      content: fallback.length
        ? `${occasion ? `For something ${occasion === 'smart' ? 'smart' : occasion}` : 'For today'}, I’d go with the first one: ${fallback[0].reasons[0]?.toLowerCase() ?? 'it all works together'}.`
        : 'I need a few more pieces (a top, a bottom and shoes) to put a look together.',
      outfits: fallback.map((o, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds: o.items.map((i) => i.id) })),
      actions: first.length
        ? [{ type: 'tryOn', label: 'Try it on', itemIds: first }, day ? { type: 'plan', label: 'Plan it', day, itemIds: first } : { type: 'wear', label: 'Wearing it today', itemIds: first }]
        : [{ type: 'go', label: 'Add clothes', to: 'closet' }],
      followUps: ['Something smarter', 'What should I buy to go with it?', 'Plan my week'],
    };
  }

  return {
    ...base,
    content: 'I can dress you from your closet, plan your week, tell you what to buy next, try things on you, and pack for trips. What do you need?',
    followUps: ['What should I wear today?', 'What should I buy next?', 'Plan my week'],
  };
}
