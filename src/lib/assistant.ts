import { dressFor, inWords, temp, weatherAvailable, type Forecast, type Weather } from './weather';
import { tasteOf } from './looks';
import type { Item, SavedOutfit, Shape, Signal, Season, Style } from '../types';
import { SHAPES } from '../types';
import { hexToHsl, colorName, isNeutral, PALETTE } from './colors';
import { alreadySaid, freshOf, wasSaid, remark, pickOf, plainly } from './say';
import { careFor } from './care';
import { aboutLook, inThread, firstShown } from './thread';
import { meaning as meaningOf } from './glossary';
import { early, nextFact, colorsWith, knowHow } from './knowhow';
import { appHelp } from './help';
import { colorIn, shapeIn } from './names';
import { pieceFrom, listIn, namesIn, saidToOwn } from './owned';
import { told } from './told';
import { displayCurrency, money, price, priceValue, total } from './money';
import { planTrip } from './pack';
import { familyOf, colorsIn, meant, MOURNING, sceneIn, WORDS, climateOf, placeOf, type Meant, type Scene } from './words';
import { offDuty, purposeOf, type Purpose, tooCasual, worn, stylesFor } from './styles';
import { gapsIn } from './gaps';
import { carry, lastAsked, PRICE, tidy, writtenOut } from './talk';
import { NotConfigured, post } from './ai';
import { requireAiConsent } from './consent';
import { plural, similarOwned, countOutfits, currentSeason, dayKey, generateOutfits, GOOD, matchStats, outfitKey, scoreOutfit, stillNeeds, warmth, type GenerateOptions, type ScoredOutfit, suitOf, suitsIn } from './outfits';
import { localStyleProfile } from './style';
import { capability, dataUrlToBlob, IS_ARTIFACT } from './platform';
import { DRESSY, dressiness, dressy, shopPicks, weekOf } from './ahead';
import { ONE_FAMILY, learnTaste, recommend, wants, type RecPick } from './recommend';

/**
 * Hanger's assistant: one conversation that can see your whole closet, knows your taste
 * (from the on-device recommender) and can act: dress you, try things on, plan days,
 * log what you wore, save pieces, and search stores for you.
 *
 * With Claude available (the artifact, a server with ANTHROPIC_API_KEY, or Vercel AI Gateway) it answers
 * anything. Without it, a smaller on-device brain still handles the common asks.
 */

export { shopPicks, weekOf };

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export type AssistantAction =
  | { type: 'tryOn'; label: string; itemIds: string[] }
  | { type: 'wear'; label: string; itemIds: string[]; /** A day in the past; today when missing. */ day?: string }
  | { type: 'save'; label: string; itemIds: string[] }
  | { type: 'away'; label: string; itemIds: string[]; away: boolean }
  | { type: 'remove'; label: string; itemIds: string[] }
  | { type: 'plan'; label: string; day: string; itemIds: string[] }
  | { type: 'search'; label: string; query: string }
  | { type: 'addToCloset'; label: string }
  | { type: 'own'; label: string; names: string[] }
  /** Follow the weather in this city from now on. */
  | { type: 'city'; label: string; city: string }
  | { type: 'go'; label: string; to: 'closet' | 'outfits' | 'shop' | 'planner' | 'pack' | 'style' | 'finds'; pack?: { days?: number; occasions?: Style[]; season?: Season; packed?: string[]; skip?: string[] } };

export interface AssistantTurn {
  role: 'user' | 'assistant';
  content: string;
  /** Small preview of a photo you sent (kept with the conversation). */
  image?: string;
  outfits?: { title: string; itemIds: string[] }[];
  picks?: { itemId: string; reason: string }[];
  /** Things they own, to look at: "show me my shoes", what to pack. */
  pieces?: string[];
  /** What was recognized in the photo you sent, so its outfits can be shown. */
  seen?: Item[];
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
  /** The coming week's weather, when they gave a city in Settings. */
  forecast?: Forecast;
  /** Store search is possible (server with web search). */
  canSearch: boolean;
  maxPrice?: number;
  /** Off when someone wants to buy less: no shopping picks anywhere. */
  shopNudges?: boolean;
}

/** Splits a streamed answer: the reply people read, then the cards as JSON. */
const MARK = '<<CARDS>>';

export const ASSISTANT_RULES = `You are Hanger, a personal AI stylist that lives in someone's clothing app. You can see their whole closet, what they wore lately, what they plan to wear, what they save, and a ranked list of pieces to buy that Hanger's recommender picked for their taste.

How to answer:
- Be plain and brief: one or two short sentences, like a good tailor. No greetings, compliments, filler or emojis. Name their actual pieces.
- When they ask what to wear, give complete outfits using only closet ids: a top and bottom (or a dress or jumpsuit), shoes, and optionally outerwear and one accessory. Never two pieces of one category. Skip pieces marked away (in the wash). Prefer pieces they haven't worn in a while and that suit the season.
- If buyLess is true, they want to buy less: never suggest buying; answer with what they own.
- Your earlier outfits are in the conversation with their ids. "Warmer", "different shoes" or "not that" is about the last one: change what they asked and keep the rest. What they ruled out ("no boots") stays out for the whole conversation.
- A new plan (dinner, the office, brunch) gets a different top and bottom than your last few outfits, unless they ask for the same.
- Pieces made for one thing (wedding dress, swimwear, rain boots, ski or gym gear, pajamas, Christmas sweaters) only come out for that thing. Nothing loud for work, funerals or worship; nothing precious for hikes or the gym; a tie needs a collar.
- Two events on two days ("a wedding Friday and a hike Saturday") get one outfit each, titled with the day, each with a "plan" action for that day.
- Be honest about the cold: a trench, denim or leather jacket is not enough below freezing. Say so, add layers, and mention a warmer coat.
- If they ask for a piece they don't own, say so and offer the closest one they do. Never pass one piece off as another.
- If someone is hurting or in danger, put clothes aside: be kind, and point them to people who can help near them.
- When buying is relevant, recommend from the "shop" list by id, using its "why" when it fits. Never invent shop ids. At most 3.
- If they send a photo: say what the piece is, how it would work with their closet, and suggest outfits with it. If it is something they want to buy, add a "search" action to find it in stores. If it looks like their own piece, add an "addToCloset" action.
- Offer useful next steps as actions (buttons the person taps): "tryOn" (itemIds), "wear" (log as worn today, itemIds), "plan" (day YYYY-MM-DD, itemIds), "search" (query, words to search stores for${''}), "addToCloset", "go" (to: closet, outfits, shop, planner, pack, style or finds). Give each a short label like "Style it" or "Plan for Friday". 0-3 actions.

Format: first write your reply as plain text (no markdown, no JSON). Then, on a new line, write ${MARK} followed by one JSON object for the cards and buttons:
{"outfits": [{"title": "short", "itemIds": ["closet ids"]}], "picks": [{"itemId": "shop id", "reason": "one sentence"}], "actions": [{"type": "tryOn|wear|plan|search|addToCloset|go", "label": "...", "itemIds": [], "day": "", "query": "", "to": ""}]}
Use empty arrays when there is nothing to show.`;


/** Where the words end and the cards begin, even when the marker is missing. */
const endOfWords = (t: string) => /<<|\n\s*```|\n\s*\{\s*(?:"|$)/.exec(t)?.index ?? -1;
/** Chat shows plain words: no asterisks, hashes or bullets left over from markdown. */
const plainWords = (t: string) => t.replace(/\*\*|__|`/g, '').replace(/^#+\s+/gm, '').replace(/^\s*[-*•]\s+/gm, '').replace(/(^|\s)\*(\S[^*\n]*)\*/g, '$1$2').replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/ {2,}/g, ' ').trim();

/** The readable part of an answer that is still being written. */
export function replySoFar(text: string): string {
  const t = text.trimStart();
  if (/^(?:\{|```)/.test(t)) return '';
  const cut = endOfWords(t);
  return plainWords(cut >= 0 ? t.slice(0, cut) : t);
}

/** Turns a finished answer (reply, marker, JSON) into the shape clean() reads. */
export function parseAnswer(text: string): Record<string, unknown> {
  const t = text.trim();
  const at = t.indexOf(MARK);
  const json = (s: string): Record<string, unknown> => {
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a < 0 || b < a) return {};
    try {
      const v = JSON.parse(s.slice(a, b + 1));
      return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  if (at >= 0) return { ...json(t.slice(at + MARK.length)), reply: t.slice(0, at).trim() };
  if (/^(?:\{|```)/.test(t)) return json(t);
  const cut = endOfWords(t);
  return cut >= 0 ? { ...json(t.slice(cut)), reply: t.slice(0, cut).trim() } : { reply: t };
}

/** An earlier answer the way the AI wrote it, cards included, so "warmer" is about the outfit on screen. */
export function recall(t: AssistantTurn, streamed: boolean): string {
  const words = t.image ? `${t.content} (sent a photo)`.trim() : t.content;
  if (t.role !== 'assistant' || !(t.outfits?.length || t.picks?.length)) return words;
  const cards = { outfits: (t.outfits ?? []).map((o) => ({ title: o.title, itemIds: o.itemIds })), picks: (t.picks ?? []).map((p) => ({ itemId: p.itemId, reason: p.reason })) };
  return streamed ? `${words}\n${MARK}${JSON.stringify(cards)}` : JSON.stringify({ reply: words, ...cards });
}

const daysAgo = (t?: number) => (t ? Math.round((Date.now() - t) / 86400000) : undefined);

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
    weather: ctx.forecast && Object.fromEntries(Object.entries(ctx.forecast).map(([d, w]) => [d, `${w.low} to ${w.high}°C, ${w.label.toLowerCase()}`])),
    planned: Object.fromEntries(next7.filter((d) => ctx.plans[d]?.length).map((d) => [d, ctx.plans[d]])),
    wishlist: ctx.wishlist.map((i) => i.name),
    buyLess: ctx.shopNudges === false || undefined,
    shop: (ctx.shopNudges === false ? [] : picks).map((p) => ({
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
  (input: unknown, opts?: Record<string, unknown>): Promise<{ text: string; truncated?: boolean }>;
  json: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown>;
  limits: () => Promise<{ images?: { maxCount: number } }>;
}

/**
 * Asks Claude. Inside an artifact the answer streams: onText gets the readable reply
 * as it is written, so the bubble fills in word by word.
 */
export async function askAssistant(ctx: AssistantContext, history: AssistantTurn[], photo?: string, onText?: (reply: string) => void, signal?: AbortSignal): Promise<AssistantTurn> {
  await requireAiConsent();
  const data = contextFor(ctx);
  const messages = history.slice(-12).map((t) => ({ role: t.role, content: recall(t, IS_ARTIFACT) }));
  while (messages.length && messages[0].role !== 'user') messages.shift();
  let raw: Record<string, unknown>;
  if (IS_ARTIFACT) {
    const sample = await capability<SampleFn>('sample');
    if (!sample) throw new NotConfigured('Claude isn’t available in this view.');
    const canSee = !!photo && !!(await sample.limits().catch(() => null))?.images;
    // Sampling has no system prompt: the brief and their data ride on the first question.
    const brief = `${ASSISTANT_RULES}\n\nTheir data:\n${JSON.stringify(data)}\n\nThe conversation starts now.`;
    const input = messages.map((m, n) => (n === 0 ? { ...m, content: `${brief}\n\n${m.content}` } : m));
    try {
      const res = await sample(input, {
        modelTier: 'default',
        cache: false,
        signal,
        onText: ({ text }: { text: string }) => onText?.(replySoFar(text)),
        ...(canSee ? { images: [dataUrlToBlob(photo!)] } : {}),
      });
      raw = parseAnswer(res.text);
    } catch (e) {
      const code = (e as { code?: string }).code;
      const partial = (e as { text?: string }).text;
      if (code === 'not_granted' || code === 'sampling_disabled' || code === 'capability_disabled') throw new NotConfigured('This page isn’t allowed to use Claude.');
      if (code === 'rate_limited') throw new Error('Claude is busy or your usage limit was reached. Try again in a little while.');
      if (signal?.aborted && partial) raw = parseAnswer(partial);
      else if (signal?.aborted) throw new Error('Stopped.');
      else throw new Error('I couldn’t answer that one. Try again.');
    }
  } else {
    raw = await post('/api/chat', { context: data, messages, photo });
  }
  // Cut off or garbled: the caller falls back to the on-device stylist.
  if (!String(raw.reply ?? '').trim() && !(raw.outfits as unknown[] | undefined)?.length) throw new Error('I couldn’t answer that one. Try again.');
  return clean(raw, ctx);
}

/** Keep only real ids and well-formed actions, whatever the model sent. */
export function clean(raw: Record<string, unknown>, ctx: AssistantContext): AssistantTurn {
  const own = new Set(ctx.wardrobe.map((i) => i.id));
  const shop = new Set(ctx.shop.map((i) => i.id));
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]).filter((x) => x != null) : []);
  const ids = (v: unknown) => arr<string>(v).map(String).filter((id) => own.has(id) || shop.has(id));
  const mine = new Map(ctx.wardrobe.map((i) => [i.id, i]));
  /** One piece of each kind, two extras at most, nothing that's in the wash or made up. */
  const wearable = (v: unknown) => {
    const said = arr<string>(v).map(String);
    const seen: Partial<Record<Item['category'], number>> = {};
    const kept = said.map((id) => mine.get(id)).filter((i): i is Item => !!i && !i.away && (seen[i.category] = (seen[i.category] ?? 0) + 1) <= (i.category === 'accessory' ? 2 : 1));
    // Losing the trousers to a made-up id leaves half an outfit: skip that one.
    const whole = kept.some((i) => i.category === 'dress') || (kept.some((i) => i.category === 'top') && kept.some((i) => i.category === 'bottom'));
    return kept.length === said.length || whole ? kept.map((i) => i.id) : [];
  };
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
    content: plainWords(String(raw.reply ?? '')) || 'Here’s what I’d do.',
    outfits: arr<{ title?: unknown; itemIds?: unknown }>(raw.outfits)
      .map((o) => ({ title: String(o.title ?? ''), itemIds: wearable(o.itemIds) }))
      .filter((o) => o.itemIds.length >= 2)
      .slice(0, 3),
    picks: arr<{ itemId?: unknown; reason?: unknown }>(raw.picks)
      .map((p) => ({ itemId: String(p.itemId ?? ''), reason: String(p.reason ?? '') }))
      .filter((p) => ctx.shopNudges !== false && shop.has(p.itemId) && !own.has(p.itemId))
      .slice(0, 3),
    actions: actions.slice(0, 4),
    followUps: arr<string>(raw.followUps).map(String).filter(Boolean).slice(0, 3),
    source: 'ai',
    at: Date.now(),
  };
}

// ---------- On-device brain (no AI connection) ----------

const OCCASIONS: [RegExp, Style][] = [
  [/\bwork(?:ing)? (?:from|at) home\b|\bwfh\b|\bhome office\b|\b(?:kid|child|toddler|son|daughter|niece|nephew)'?s?'? (?:\d+(?:st|nd|rd|th) )?(?:birthday|party|play ?date)\b|\bplaygrounds?\b|\bwatch party\b|\bplay ?date\b|\bpick(?:ing)? (?:up )?(?:my |the |our )?(?:kids?|son|daughter|children)\b(?: up)?|\bschool pick ?up\b|\bnew year'?s day\b|\bsuper ?bowl\b|\bpool party\b|\bgame night\b|\bhouse ?warming\b|\b(?:store|errand|coffee|food|grocery|donut|target|costco|school) run\b|\b(?:book|chess|garden|drama|car) club\b|\brun(?:ning)? (?:some |a few |my )?errands?\b|\bspa(?: day)?\b|\btail ?gat|\b(?:poker|bingo|movie|trivia|taco|pizza) night\b|\bhospital\b(?! gala)|\btailor(?:'?s)?$|\bst\.? patrick|\bcinco de mayo\b|\bmardi gras\b|\bcute but\b|\bconfident\b/, 'casual'],
  [/\bnikk?ah\b|\bwalima\b|\bquincea|\b(?:bar|bat) mitzvah\b/, 'formal'],
  [/(?<!tennis |ball |basketball |volleyball |food |the ball )\bcourt(?:house)?\b(?! ?(?:shoes?|side))/, 'formal'],
  [/\bbachelorette\b|\bhen (?:do|party|night)\b|\bbachelor party\b|\bstag (?:do|party|night)\b|\bjury\b|\bgalentine|\brecital\b|\bschool play\b|\bmatinee\b|\b(?:look|feel) (?:more )?(?:powerful|in charge|important|like a boss)\b|\bboss (?:lady|babe|outfit|look)\b/, 'smart'],
  [/\b(?:girls'?|guys'?|boys'?|ladies'?) (?:night|trip|dinner)\b/, 'smart'],
  [/\bmasquerade\b|\bmother of the (?:bride|groom)\b|\blaw firm\b(?! party)|\bcelebration of life\b/, 'formal'],
  [/\bbroadway\b|\bpoetry\b|\bbook (?:signing|launch)\b|\bjuneteenth\b|\bfriendsgiving\b|\bproposal\b|\bpropos(?:e|ing)\b|\bspeed dating\b|\bhappy hour\b|\bmixer\b|\bfundraiser\b|\bauction\b|\bspeech\b|\bawards?\b/, 'smart'],
  [/\b(?:leg|arm|chest|back|push|pull|cardio) day\b|\bspin class\b|\bspinning class\b|\bpilates\b|\bmarathon\b|\b(?:half|5k|10k)\b(?= ?(?:marathon|run|race|$))|\brock climbing\b|\bbouldering\b|\bclimbing gym\b|\bpickleball\b|\bkayak|\bcanoe|\bpaddle ?board|\bcrossfit\b|\bzumba\b|\bdance class\b|\bboxing\b|\bkickboxing\b|\bmartial arts\b|\bkarate\b|\bjiu ?jitsu\b|\bsoccer practice\b/, 'sporty'],
  [/\bluau\b|\bbon ?fire\b|\bcampfire\b|\blake (?:day|house)\b|\bbible study\b|\bmlk day\b|\bblack history month\b|\b(?:car|bus) (?:ride|tour|trip)\b|\bwalking tour\b|\bco-?working\b|\b(?:cafe|café) work|\bwork(?:ing)? (?:in|at|from) (?:a |the )?(?:cafe|café)\b|\bteaching (?:kinder|pre|school|kids)|\bsubstitute teach|\bwaitress|\bbartend|\bhouse cleaning\b|\b(?:yard|garage|rummage) sale\b|\blaundry day\b|\bsick day\b|\blazy (?:day|sunday|saturday|morning)\b|\bsail(?:ing)?\b|\bhaunted house\b|\bretreat\b|\bcorn maze\b|\bcarnival\b|\bfairs?\b(?! ?(?:enough|skin|hair|isle))|\bcircus\b|\bparade\b|\bplanetarium\b|\bbotanical\b|\blaser tag\b|\bmini ?golf\b|\bgo.?kart/, 'casual'],
  [/\brave\b|\bmosh|\bcomic ?con\b/, 'street'],
  [/\boff-?site\b|\bconference\b|\bwine (?:tasting|bar)\b|\bwinery\b|\bvineyard\b|\b(?:horse )?races\b|\bhorse rac|\bderby\b|\bvegas\b|\bcasino\b|\bcruise\b|\bnetworking\b|\bjob fair\b|\bgallery\b|\breunion\b|\bballet\b(?! flats?)|\bsymphony\b|\bcomedy (?:show|club)\b|\brehearsal\b|\bbig day\b/, 'smart'],
  [/\bprofessional\b|\bcorporate\b|\bbusiness[- ]casual\b|\bpolished\b|\b(?:boy|girl)friend would (?:like|love)\b/, 'smart'],
  [/\beid\b|\biftar\b|\bramadan\b|\bsuhoor\b|\bhanukkah\b|\bpassover\b|\bdiwali\b|\bseder\b|\blunar new year\b|\bjumm?u?'?ah\b|\bmosque\b|\bmasjid\b|\bsynagogue\b|\btemple\b|\beaster\b|\bbaptism\b|\bchristening\b|\bfirst communion\b|\bquincea[nñ]era\b|\bvalentine|\banniversary\b|\bphoto ?shoot|\bheadshot|\bpicture day\b|\b(?:family|graduation) (?:pictures|photos)\b/, 'smart'],
  [MOURNING, 'formal'],
  [/\bred carpet\b/, 'formal'],
  [/wedding|\b(?:semi-?)?formal|interview|gala|black tie|ceremony|graduation|\bprom\b/, 'formal'],
  [/\b(?:her|his|their|the) (?:parents|family|mom|mum|dad|folks)\b|\bwork\b|\bjob\b|in[- ]laws|thanksgiving|christmas|\bclub(bing)?\b|night out|\bgoing out\b|cocktail|\bbirthday\b|\bbar\b|old money|quiet luxury|preppy|\bclassy\b|\bsexy\b|\bhot girl\b|office|meeting|presentation|smart|dinner|\bdate\b|restaurant|\bpart(y|ies)\b|brunch|business|client|church|theat(er|re)|opera|engagement|shower|\bsteak ?house\b|\bbistro\b|\brooftop\b|\bspeakeasy\b|\b(italian|french|sushi|steak|nice|fancy) (place|spot)\b|\b(rich|expensive|sophisticated|elegant|put together)\b|zoom|video call|new year/, 'smart'],
  [/gym(?! then| and then)|(?<!\bi )\brun\b|\bhoop(?:ing|s)\b(?! earring)|\brunning\b(?! (?:late|low|out|around|behind|errands))|\bsport|\bhik(e|ing)\b|workout|yoga|\bactive\b|\bactivewear\b|tennis|\bgolf/, 'sporty'],
  [/street|concert|\b(?:nba|nfl|mlb|nhl|basketball|football|baseball|hockey|soccer) (?:game|match)\b|\bcourtside\b|\btail ?gat|\bgrunge|\bedgy\b|festival|\bskate ?(?:park|board)/, 'street'],
  [/\bbeach|\bpool\b|\bbbq\b|\bmoving\b|\bpaint(?:ing)?\b|\bgarden|\broad trip\b|\bcamping\b|\bfishing\b|\bhunting\b|\bbik(?:e|ing)\b|\bcycling\b|\bzoo\b|\bescape room\b|\bpaintball\b|\bboat\b|\bcruise\b|\btrain ride\b|\bshopping\b|\bvolunteer|\bsoccer mom\b|\b(?:baseball|football|basketball|hockey|soccer) (?:game|match)\b|\bstadium\b|\bmuseum\b|\bbowling\b|\bkaraoke\b|\btrivia\b|\barcade\b|\b(?:ice|roller)[- ]skat|\bsledding\b|\bski(?:ing|s)?\b|\bsnowboard|\bdentist\b|\bdoctor|\bcoffee\b(?! ?stain)|\b(?:farmers|flea|christmas) market\b|\bpark\b|\blibrary\b|\baquarium\b|\bmall\b|\bpumpkin patch\b|\bapple picking\b|\bboardwalk\b|\bmini ?golf\b|\blaser tag\b|\btheme park\b|\bdisney|\bbabysit|\bstudying\b|\bvet\b|\bhaircut\b|\bbarber\b|\bsleepover\b|\bhangout|\bhang(?:ing)? out\b|\bdog\b|barbecue|picnic|\bschool\b|\bclass\b|\bcollege\b|movie|errand|\bplane\b|\bcomfy|\bcomfortable|\bcozy|grocer|airport|lounge|\blunch|\bfamily\b|\bparents\b|grandma|visiting|\bcasual\b/, 'casual'],
  [/\bi'?m an? (?:\w+ )?(?:teacher|lawyer|attorney|accountant|banker|consultant|realtor|receptionist|manager|professor|assistant|doctor|paralegal|broker|journalist|librarian)\b/, 'smart'],
  [/\bi'?m an? (?:\w+ )?(?:student|barista|waiter|waitress|server|cook|nurse|designer|developer|programmer|photographer|driver|cashier|nanny|mechanic|carpenter|electrician|plumber|farmer)\b/, 'casual'],
];

/** When the closet has nothing for an occasion, the next closest thing to try. */
const NEXT_BEST: Record<Style, Style[]> = { formal: ['smart'], smart: [], sporty: [], street: ['casual'], casual: [] };
const weekdayIn = (q: string): string | undefined => {
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const d = new Date();
  if (/day after/.test(q)) {
    d.setDate(d.getDate() + 2);
    return dayKey(d);
  }
  if (/tomorrow/.test(q)) {
    d.setDate(d.getDate() + 1);
    return dayKey(d);
  }
  const n = names.findIndex((w) => q.includes(w));
  if (n < 0) return undefined;
  d.setDate(d.getDate() + ((n - d.getDay() + 7) % 7 || 7));
  return dayKey(d);
};

const NUM: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14 };

/** "three days", "4 nights", "a long weekend" → number of days. */
export function tripDays(q: string): number | undefined {
  const m = q.match(/\b(\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen)[\s-]*(day|night)s?\b/);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUM[m[1]];
    return Math.max(1, Math.min(14, m[2] === 'night' ? n + 1 : n));
  }
  // "Friday to Sunday" is three days.
  const names = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const span = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]* (?:to|through|thru|until|till|-|–) (sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/.exec(q);
  if (span) return ((names.indexOf(span[2]) - names.indexOf(span[1]) + 7) % 7 || 7) + 1;
  if (/long weekend/.test(q)) return 3;
  if (/weekend/.test(q)) return 2;
  if (/\b(?:two|2|three|3|four|4) weeks|fortnight/.test(q)) return 14;
  if (/\bweek\b/.test(q)) return 7;
  return undefined;
}

/** A place name: "in Lisbon", "to New York". Uses the original capitalisation. */
function placeIn(question: string): string | undefined {
  const m = question.match(/\b(?:in|to)\s+([A-Z][\p{L}'-]+(?:\s+[A-Z][\p{L}'-]+)?)/u);
  return m?.[1];
}

/** "$30", "under 40", "budget of 50" → 30 / 40 / 50. */
export function budgetIn(q: string): number | undefined {
  const m = q.match(/(?:under|below|less than|budget(?: of| is)?|max(?:imum)?|up to|around|about|more than|over)(?: like| about)?\s*[$£€₺¥₹₩]?\s*(\d{1,5})\b(?! ?(?:years|days|pieces|outfits|degrees|people|minutes|hours|weeks))/) ?? q.match(/[$£€₺¥₹₩]\s*(\d{1,5})/) ?? q.match(/\b(\d{1,5}) (?:dollars|bucks|euros?|pounds?|liras?|tl|yen|rupees|pesos|francs|dirhams)\b/);
  return m ? Number(m[1]) : undefined;
}

const BAD = /Mixes dressy|Little contrast|compete|Mixed seasons|is more for|look like Christmas/;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

/** "an orange tee", "black jeans" */
const aOr = (w: string) => `${/s$/.test(w) && !/dress$/.test(w) ? '' : /^[aeiou]/.test(w) ? 'an ' : 'a '}${w}`;
const tintOf = (w: string) => (PALETTE.find((p) => w.includes(p.name.toLowerCase())) ?? PALETTE.find((p) => p.name === familyOf(colorsIn(w)[0])?.[0]))?.hex ?? '#8a8a8a';

/** How an answer starts when there's nothing special to say: the picture below names the pieces. */
const LEAD = ['Here’s what I’d wear. ', 'I’d go with this. ', 'This is the one. ', 'Start with this. ', 'My vote goes to this. ', 'Try this. '];

/** "The camel wool coat, cream knit and indigo jeans, with the chelsea boots. Tonal color story." */
export function describe(o: ScoredOutfit, brief = false, skip?: RegExp): string {
  const shoes = o.items.find((i) => i.category === 'shoes');
  const main = o.items.filter((i) => i.category !== 'shoes' && i.category !== 'accessory').map((i) => i.name.toLowerCase());
  const acc = o.items.find((i) => i.category === 'accessory');
  if (!shoes && acc) main.push(acc.name.toLowerCase());
  let text = `The ${list(main)}`;
  if (shoes) text += `, with the ${shoes.name.toLowerCase()}`;
  if (shoes && acc) text += ` and ${acc.name.toLowerCase()}`;
  const own = remark(o.items);
  const reasons = o.reasons.filter((r) => !BAD.test(r) && !skip?.test(r));
  // Said about these pieces beats said about any outfit, so the general lines only fill in.
  const why = [
    ...(own ? [own] : []),
    ...(own ? reasons.filter((r) => !/^(?:Neutral|Cohesive|Mostly|Crisp|Layered|Shoes echo)/.test(r)) : reasons).map((r, i) => plainly(r, pickOf(o.key) + i)),
  ]
    .filter((w, n) => !n || !wasSaid(w))
    .slice(0, 2);
  // The picture right below shows the pieces, so an answer that already said something only adds why.
  if (brief) return why.length ? `${why.map((w, n) => (n ? lower(w) : w)).join(', and ')}.` : '';
  return `${text}.${why.length ? ` ${why.map((w, n) => (n ? lower(w) : w)).join(', and ')}.` : ''}`;
}

/** What you'd leave at home for a wedding, if you own something else for that spot. */
const RELAXED = new Set<Shape>(['tee', 'hoodie', 'jeans', 'shorts', 'sneakers', 'cap', 'beanie']);
function dressedUp(pool: Item[]): Item[] {
  const relaxed = (i: Item) => RELAXED.has(i.shape) || offDuty(i) || (i.styles.includes('sporty') && !i.styles.includes('smart'));
  const has = new Set(pool.filter((i) => !relaxed(i)).map((i) => i.category));
  return pool.filter((i) => !relaxed(i) || (i.category !== 'accessory' && !has.has(i.category)));
}

/** How much of an outfit is in the asked color. Bags and hats count for less than clothes. */
const share = (o: { items: Item[] }, color: NonNullable<Scene['color']>) => {
  const size = (i: Item) => (i.category === 'accessory' ? 0.4 : i.category === 'shoes' ? 0.7 : 1);
  return o.items.reduce((n, i) => n + (color.hit(i) ? size(i) : 0), 0) / o.items.reduce((n, i) => n + size(i), 0);
};

/** Leaves the wrong weather in the closet, as long as something is left to wear. */
function forWeather(all: Item[], scene: Scene, warmer: boolean, lock: Item[]): Item[] {
  const hot = new Set<Shape>(['coat', 'jacket', 'knit', 'hoodie', 'cardigan', 'boots', 'beanie', 'scarf', 'gloves']);
  const cold = new Set<Shape>(['shorts', 'sandals', 'cap', 'sunglasses']);
  const wrong = scene.season === 'summer' && !warmer ? hot : scene.season === 'winter' ? cold : undefined;
  let pool = all;
  const drop = (bad: (i: Item) => boolean) => {
    for (const c of ['outerwear', 'accessory', 'top', 'bottom', 'dress', 'shoes'] as const) {
      const rest = pool.filter((i) => i.category !== c || !bad(i) || lock.includes(i));
      if (c === 'outerwear' || c === 'accessory' || rest.some((i) => i.category === c)) pool = rest;
    }
  };
  if (wrong) drop((i) => wrong.has(i.shape) && !worn(i));
  if (scene.indoors) drop((i) => i.shape === 'coat' || i.shape === 'jacket' || (i.category === 'accessory' && !['tie', 'watch', 'jewelry'].includes(i.shape) && !worn(i)));
  if (scene.rain) {
    drop((i) => i.shape === 'sandals');
    drop((i) => i.shape === 'heels');
    drop((i) => i.shape === 'flats' || /suede|canvas|satin|silk/i.test(i.name));
  }
  if (scene.wind) drop((i) => i.shape === 'skirt' || i.shape === 'cap');
  if (scene.cool) drop((i) => i.shape === 'shorts' || i.shape === 'sandals');
  if (scene.frozen) for (const shoe of ['sandals', 'heels', 'flats']) drop((i) => i.shape === shoe);
  if (scene.snow) drop((i) => i.category === 'shoes' && i.shape !== 'boots');
  return pool;
}

const LOUD = /\b(?:crop(?:ped)? (?:top|tee)|corset|bustier|tube|bralette|cami|mini|micro|ripped|distressed|leather pants|graphic|band|jersey|hawaiian|clutch|fishnets?|sheer|mesh|backless|tank)\b/i;
const ROUGH = /\b(?:hiking|running|crocs|flip ?flops?|slides|trail|snow|work) ?(?:boots|shoes|sneakers)?\b/i;
const FRAGILE = /\b(?:fur|trench|camel|cashmere|silk|satin|velvet|leather pants|suit|corset|clutch|linen|suede|sequin|wool coat|wool trousers)\b/i;
/** What to leave on the rail for this occasion, as long as something else can take its place. */
function mannered(all: Item[], scene: Scene, occasion: Style | undefined, lock: Item[]): Item[] {
  let pool = all;
  const drop = (bad: (i: Item) => boolean) => {
    const left = pool.filter((i) => lock.includes(i) || !bad(i));
    const has = (c: string) => left.some((i) => i.category === c);
    const pair = has('top') && has('bottom');
    pool = pool.filter((i) => left.includes(i) || !(['outerwear', 'accessory'].includes(i.category) || (i.category === 'shoes' ? has('shoes') : i.category === 'dress' ? pair : pair || has('dress'))));
  };
  if (scene.active) {
    // A cold run or hike wants sleeves.
    if (!scene.gym && (scene.frozen || (scene.season ?? currentSeason()) === 'winter')) drop((i) => i.category === 'top' && warmth([i]) < 1.5);
    for (const shoe of ['heels', 'sandals', 'dressShoes', 'flats']) drop((i) => i.shape === shoe);
    drop((i) => i.shape === 'blazer' || ['tie', 'jewelry', 'bag'].includes(i.shape) && !/backpack/i.test(i.name));
    drop((i) => i.category === 'dress' || i.shape === 'skirt' || FRAGILE.test(i.name));
  } else if (scene.proper || occasion === 'smart' || occasion === 'formal') {
    drop((i) => ROUGH.test(i.name));
    if (scene.proper) drop((i) => LOUD.test(i.name));
  }
  if (scene.season === 'summer') drop((i) => /\b(?:wool|cable|fleece|velvet|corduroy|leather pants|fur|flannel|turtleneck)\b/i.test(i.name));
  // Bare legs at 20 degrees only for something dressy.
  if ((scene.snow || scene.frozen) && occasion !== 'formal') drop((i) => i.shape === 'skirt' || i.shape === 'dress');
  if (scene.snow || scene.frozen) drop((i) => /\b(?:sun ?dress|linen|sandals|crop|tube|tank|mini)\b/i.test(i.name));
  return pool;
}

/** Says so when the closet can't quite dress someone for the occasion. */
const shortOf = (occasion: Style | undefined, relaxed: Style | 'any' | undefined) =>
  !occasion || !relaxed
    ? ''
    : occasion === 'sporty'
      ? 'Nothing made for sports yet, so this is the easiest to move in. '
      : relaxed === 'any'
        ? occasion === 'formal' ? 'This is the dressiest mix you own. One smart piece would lift it, and borrowing it for the day counts. ' : 'This is the dressiest mix you own. '
        : `You don’t have a full ${occasion} outfit yet, so this is ${relaxed === 'smart' ? 'the smartest you own' : `your best ${relaxed} option`}. `;

/** "Monochrome" without a color: the one this closet can really do, from tops and bottoms alike. */
function oneColor(pool: Item[], scene: Scene): Scene {
  let best: { word: string; n: number } | undefined;
  for (const word of ['black', 'white', 'grey', 'navy', 'blue', 'brown', 'beige', 'green', 'red', 'pink', 'purple']) {
    const mine = pool.filter((i) => familyOf(word)?.includes(colorName(i.color)));
    if ((mine.some((i) => i.category === 'dress') || (mine.some((i) => i.category === 'top') && mine.some((i) => i.category === 'bottom'))) && mine.length > (best?.n ?? 0)) best = { word, n: mine.length };
  }
  return best ? { ...scene, color: { word: best.word, all: true, hit: (i) => familyOf(best.word).includes(colorName(i.color)) } } : scene;
}

/** One line on how the answer fits the weather and the color they asked for. */
function setting(scene: Scene, look: ScoredOutfit | undefined, warmer = false): string {
  if (!look) return '';
  const c = scene.color;
  if (c) {
    const s = share(look, c);
    if (c.word === 'dark') return s > 0.5 ? 'Dark and quiet, which is right for the day. ' : 'It’s brighter than the day asks for, so borrow something black or navy if you can. ';
    if (c.word === 'quiet') return look.items.every(c.hit) ? 'Nothing bright in it. ' : 'This is as quiet as your closet gets for this. ';
    if (c.word === 'darker') return s >= 0.6 ? 'Darker. ' : 'As dark as your closet goes for this. ';
    if (c.word === 'one bright') return look.items.filter(c.hit).length === 1 ? 'One bright piece, and the rest stays quiet. ' : look.items.some(c.hit) ? 'As close to one bright piece as your closet gets. ' : 'You own mostly neutrals, so nothing bright to add. ';
    if (c.word === 'color') return look.items.some(c.hit) ? 'With some color in it. ' : 'You own mostly neutrals, so this is as colorful as it gets. ';
    if (s >= (c.all ? 0.95 : 0.4)) return c.all ? (c.word === 'neutrals' ? 'All neutrals. ' : `Head to toe ${c.word}. `) : '';
    return look.items.some(c.hit) ? `You don’t have enough ${c.word} for ${c.all ? 'head to toe' : 'a whole look'}, so this is the closest. ` : `You don’t own anything ${c.word} that works here. `;
  }
  const warm = warmth(look.items);
  const top = look.items.find((i) => i.category === 'outerwear');
  if ((scene.frozen || scene.snow) && top && THIN.test(top.name) && !scene.active) return `${/trench/i.test(top.name) ? 'A trench' : 'That jacket'} is thin for ${scene.snow ? 'snow' : 'a day below freezing'}: wear every layer, tights or long johns too${look.items.some((i) => i.shape === 'boots') ? '' : ', and swap in boots if you can get some'}. `;
  if (scene.snow && !look.items.some((i) => i.category === 'outerwear')) return `This won’t be enough for snow: you need a warm coat over it${look.items.some((i) => i.shape === 'boots') ? '' : ', and boots'}. Until then, wear every layer you have. `;
  if (scene.snow) return look.items.some((i) => i.shape === 'boots') ? 'Warm layers, and boots for the snow. ' : 'Warm layers for the snow. You’ll want boots if you can get some. ';
  if (scene.rain) return look.items.some((i) => i.category === 'outerwear') ? 'A layer on top for the rain. ' : 'Take an umbrella with this one. ';
  if (scene.wind) return look.items.some((i) => i.category === 'outerwear') ? 'A layer to keep the wind out, and nothing that blows around. ' : 'Nothing here blows around. ';
  if (scene.frozen && !look.items.some((i) => i.category === 'outerwear')) return scene.active ? 'Dress in thin layers you can open up: you’ll be warm in ten minutes. ' : 'You’ll want a real coat over this. ';
  if (scene.season === 'summer' && !warmer) return warm <= 2.5 ? 'Light enough for the heat. ' : 'The lightest that still fits the occasion. ';
  if (scene.season === 'winter') return warm >= 6 ? 'Warm enough for the cold. ' : '';
  return '';
}

/** The best few that also differ from each other: repeating a top counts most, shoes least. */
const REPEAT: Record<Item['category'], number> = { top: 0.14, dress: 0.2, bottom: 0.1, outerwear: 0.05, accessory: 0.08, shoes: 0.03 };
function varied(ranked: { o: ScoredOutfit; r: number }[], n: number, accessories = false): ScoredOutfit[] {
  const clothes = (o: ScoredOutfit) => outfitKey(o.items.filter((i) => i.category !== 'accessory'));
  let left = [...ranked].sort((a, b) => b.r - a.r).slice(0, 600);
  const out: ScoredOutfit[] = [];
  const used = new Map<string, number>();
  while (out.length < n && left.length) {
    const cost = (x: { o: ScoredOutfit; r: number }) => x.r - x.o.items.reduce((s, i) => s + (used.get(i.id) ?? 0) * REPEAT[i.category], 0);
    const next = left.reduce((a, b) => (cost(b) > cost(a) ? b : a));
    out.push(next.o);
    next.o.items.forEach((i) => used.set(i.id, (used.get(i.id) ?? 0) + 1));
    // The same clothes with a bag added isn't another option.
    left = left.filter((x) => x !== next && (accessories || clothes(x.o) !== clothes(next.o)));
  }
  return out;
}

/** Looks for an occasion, relaxing step by step (formal → smart → anything) so there is always an answer. */
/** "I live in Boston", "set my city to New York": the city, spelled properly. */
export function cityIn(question: string): string | undefined {
  const m = /^(?:(?:hey|hi|ok|okay|and|so|well|btw)[, ]+)*(?:i(?:['’]?m| am)? (?:live|living|based|located|staying) in|i(?:['’]?ve)? (?:just |recently )?moved to|(?:my|the) (?:city|town|location) is|(?:set|change|update|make) (?:my |the )?(?:city|location|weather|town) to|use (?:the )?weather (?:in|for|from)|i(?:['’]m| am) from) (?:the )?([\p{L}][\p{L}'’. -]{1,40}?)(?: (?:now|btw|by the way|city))?[!.]*$/iu.exec(question.trim());
  if (!m || shapeIn(m[1]) || /\b(?:tonight|today|work|home|bed|school|college|denim|black|grey|gray|white|navy|beige|color|neutrals|athleisure|fear|my|a|an|jeans|sweats|leggings|house|apartment|dorm|place|climate|area|suburbs|country|city|town|and|but|where|with|clothes|cold|hot|warm|rainy|humid)\b/i.test(m[1])) return undefined;
  return m[1].trim().replace(/(^|[ -])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
}

/** Today's forecast, for outfits meant for today. Set for each question; whether an outfit used it is `skyUsed`. */
let sky: Scene | undefined;
let skyUsed = false;
/** How often each piece was the pick lately in this conversation: dinner, the office and brunch shouldn't all get the same sweater. */
let suggested = new Map<string, number>();
const TIRED: Partial<Record<Item['category'], number>> = { top: 0.1, dress: 0.1, bottom: 0.05, shoes: 0.03, accessory: 0.04, outerwear: 0.04 };
function picksOf(history: AssistantTurn[]): Map<string, number> {
  const n = new Map<string, number>();
  history.filter((t) => t.role === 'assistant' && t.outfits?.length).slice(-4).forEach((t) => t.outfits![0].itemIds.forEach((id) => n.set(id, (n.get(id) ?? 0) + 1)));
  return n;
}
const ELSEWHEN = /\b(?:tomorrow|yesterday|week|weekend|weekday|month|trip|vacation|holiday|pack|packing|travel\w*|next|later this|spring|summer|autumn|fall|winter|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|june|july|august|september|october|november|december)\b/;
function skyOf(w: Weather | undefined): Scene | undefined {
  if (!w) return undefined;
  const { season } = dressFor(w);
  return { season, cool: w.high < 20 || undefined, frozen: w.high <= 1 || undefined, rain: (w.rainChance >= 50 && w.label !== 'Snow') || /Rain|Drizzle|Thunder/.test(w.label) || undefined, snow: w.label === 'Snow' || undefined };
}

function looksFor(all: Item[], occasion: Style | undefined, seed: number, w: Wish = NO_WISH, lock: Item[] = [], shown: string[][] = [], scene: Scene = {}): { looks: ScoredOutfit[]; relaxed?: Style | 'any' } {
  if (sky && !scene.season && !scene.rain && !scene.snow && !scene.frozen && !scene.indoors && !scene.gym) {
    scene = { ...scene, ...sky };
    skyUsed = true;
  }
  // It's always gym season.
  const season = scene.season ?? (scene.gym && occasion === 'sporty' ? 'any' : currentSeason());
  const purposes: Purpose[] = [scene.rain || scene.snow ? 'wet' : undefined, scene.swim ? 'swim' : undefined, scene.ski || scene.snow ? 'ski' : undefined, scene.gym ? 'gym' : undefined, scene.bride ? 'bride' : undefined, scene.xmas ? 'xmas' : undefined, scene.indoors ? 'bed' : undefined, scene.festive ? 'party' : undefined].filter((p) => !!p) as Purpose[];
  const fancy = occasion === 'formal' || w.dress > 0;
  const dressed = fancy ? dressedUp(all) : all;
  // Nobody said how cold it is, but it's winter: leave the shorts at home, unless it's for the gym.
  const cool = scene.cool || (!scene.season && season === 'winter' && !scene.gym && !scene.indoors);
  const pool = mannered(scene.season || scene.rain || scene.indoors || cool ? forWeather(dressed, { ...scene, cool }, w.warm > 0, lock) : dressed, scene, occasion, lock);
  const recent = Date.now() - 3 * 86400000;
  const seen = new Set(shown.flat());
  const before = new Set(shown.map((ids) => [...ids].sort().join('|')));
  // Changing one piece: the rest already sets the style.
  // A white party is about the white: a white tee beats a smart grey sweater.
  const suited = suitOf(pool);
  const steps: (Style | 'any')[] = occasion && !w.swap && !(scene.color?.all && occasion === 'smart') ? [occasion, ...NEXT_BEST[occasion], 'any'] : ['any'];
  for (const step of steps) {
    const must = w.swap ?? (pool.some((i) => i.category === 'shoes') ? 'shoes' : undefined);
    const gen = (o: GenerateOptions) =>
      generateOutfits(pool, { occasion: step, lock, limit: Infinity, seed, diverse: false, purposes, ...o }).filter((x) => !must || x.items.some((i) => i.category === must));
    let found = gen({ season, nearSeason: fancy || w.warm !== 0 || scene.rain });
    if (!found.length) found = gen({});
    if (w.other) found = found.filter((o) => !before.has(o.key));
    if (w.than !== undefined) {
      const better = found.filter((o) => w.warm * (warmth(o.items) - w.than!) > 0);
      if (better.length) found = better;
    }
    if (w.dressThan !== undefined) {
      const better = found.filter((o) => w.dress * (dressiness(o) - w.dressThan!) > 0.01);
      if (better.length) found = better;
    }
    if (scene.frozen && !scene.snow) {
      const wrapped = found.filter((o) => o.items.some((i) => i.category === 'outerwear'));
      if (wrapped.length) found = wrapped;
    }
    if (scene.snow || scene.rain) {
      const ready = found.filter((o) => o.items.some((i) => i.category === 'outerwear') && (!scene.snow || o.items.some((i) => i.shape === 'boots')));
      if (ready.length) found = ready;
      // Leather and suede are ruined by a soaking, so they only go out when there's no other jacket.
      const proof = found.filter((o) => o.items.some((i) => i.category === 'outerwear' && !/leather|suede|shearling/i.test(i.name)));
      if (scene.rain && proof.length && !lock.some((i) => i.category === 'outerwear')) found = proof;
    }
    if (season === 'summer' && w.warm <= 0) {
      // A shirt can cross seasons; wool in July can't.
      const light = found.filter((o) => !o.items.some((i) => !lock.includes(i) && (i.shape === 'coat' || i.shape === 'knit') && !i.seasons.includes('summer') && i.seasons.length));
      if (light.length) found = light;
    }
    if (!found.length) continue;
    const ranked = found.map((o, n) => {
      let r = o.score + 0.06 * (1 - n / found.length);
      if (suggested.size && !w.swap) r -= o.items.reduce((n, i) => n + (lock.includes(i) ? 0 : (TIRED[i.category] ?? 0) * Math.min(3, suggested.get(i.id) ?? 0)), 0);
      if (scene.proper && (occasion === 'smart' || occasion === 'formal')) r -= 0.08 * o.items.filter((i) => !lock.includes(i) && RELAXED.has(i.shape)).length;
      if (purposes.length) r += 0.15 * o.items.filter((i) => purposes.includes(purposeOf(i)!)).length;
      if (scene.taste) r += 0.5 * tasteOf(scene.taste, o.items);
      if (scene.color) r += (scene.color.all ? 2.5 : 0.9) * share(o, scene.color);
      if (scene.color && !scene.color.all && o.items.some(scene.color.hit)) r += 0.2;
      // A camel coat isn't for a funeral, whatever is under it.
      if (scene.color?.word === 'one bright') r -= 1.2 * Math.abs(1 - o.items.filter(scene.color.hit).length);
      if (scene.color?.word === 'dark') r -= 0.2 * o.items.filter((i) => !scene.color!.hit(i) && !['shirt', 'blouse', 'jewelry', 'watch'].includes(i.shape)).length;
      if (scene.season === 'summer' && w.warm <= 0) r -= 0.06 * warmth(o.items);
      if (scene.snow || scene.frozen) r += 0.05 * warmth(o.items);
      // A bare shirt in January needs something over it.
      if (season === 'winter' && w.warm >= 0 && !w.swap && !scene.indoors && !scene.gym && !lock.length && !o.items.some((i) => i.category === 'outerwear')) r -= 0.15;
      if (step === 'any' && (occasion === 'smart' || occasion === 'formal')) r -= o.items.reduce((n, i) => n + tooCasual(i), 0);
      r -= 0.04 * o.items.filter((i) => (i.lastWorn ?? 0) > recent && i.category !== 'shoes' && i.category !== 'outerwear').length;
      if (w.warm) r += 0.08 * w.warm * warmth(o.items);
      if (w.dress) r += 0.2 * w.dress * dressiness(o);
      if (fancy) r += 0.25 * dressiness(o) + (o.items.some((i) => i.shape === 'shirt' || i.shape === 'blouse' || i.category === 'dress') ? 0.12 : 0);
      else if (occasion && step === 'any') r -= 0.2 * Math.abs(dressiness(o) - DRESSY[occasion]);
      // Properly dressed up means all of it: a suit jacket over a polo is only halfway there.
      // Own a suit, and an interview or a wedding is what it's for.
      if (suited && (occasion === 'formal' || (occasion === 'smart' && scene.proper)) && suitOf(o.items)) r += 0.25;
      if (occasion === 'formal' && !scene.festive) r -= 0.07 * o.items.filter((i) => i.category !== 'accessory' && !i.styles.includes('formal')).length;
      if (occasion === 'formal' && scene.festive) r -= 0.04 * o.items.filter((i) => ['top', 'bottom', 'shoes'].includes(i.category) && !i.styles.includes('formal')).length;
      // Something to move in, even when nothing was made for it.
      if (occasion === 'sporty') r -= 0.2 * o.items.filter((i) => !i.styles.includes('sporty') && !['tee', 'hoodie', 'shorts', 'sneakers'].includes(i.shape)).length;
      // Weddings and the like: a dress is the easy answer, and a colorful one when it’s warm.
      if (scene.festive && !w.swap) r -= 0.07 * o.items.filter((i) => ['knit', 'hoodie', 'cardigan', 'jeans', 'scarf', 'beanie', 'cap', 'gloves'].includes(i.shape) || (i.shape === 'bag' && /canvas/i.test(i.name))).length;
      if (scene.festive && !w.swap && o.items.some((i) => i.category === 'dress')) r += 0.1 + ((season === 'summer' || season === 'spring') && o.items.some((i) => i.category === 'dress' && !isNeutral(i.color)) ? 0.14 : 0);
      if (w.other) r -= 0.12 * o.items.filter((i) => seen.has(i.id) && i.category !== 'shoes').length;
      return { o, r };
    });
    const want = w.count ?? 3;
    const looks = varied(ranked, want, w.swap === 'accessory');
    // One idea isn't much of a choice: add a couple of the next best kind.
    if (looks.length < 2 && occasion && !w.swap && !shown.length && step !== 'any' && season !== 'summer') {
      const have = new Set(looks.map((o) => o.key));
      const wider = gen({ season, nearSeason: true, occasion: 'any' }).filter((o) => !have.has(o.key) && (occasion !== 'sporty' || !o.items.some((i) => ['jeans', 'dress', 'skirt', 'heels', 'coat', 'blazer'].includes(i.shape))));
      const near = wider.map((o) => ({ o, r: o.score - o.items.reduce((n, i) => n + (fancy || occasion === 'smart' ? tooCasual(i) : 0), 0) - 0.1 * o.items.filter((i) => looks[0]?.items.includes(i)).length }));
      looks.push(...varied(near, want - looks.length));
    }
    return { looks, relaxed: step === occasion || !occasion || steps.length === 1 ? undefined : step };
  }
  return { looks: [] };
}

// ---------- "Warmer, but without the coat" ----------

/** What someone asked to change about an outfit. */
interface Wish {
  /** Pieces to leave out, with the word they used. */
  without: Meant[];
  /** 1 warmer, -1 cooler. */
  warm: number;
  /** The warmth to beat: what's left of the outfit they found too cold or too hot. */
  than?: number;
  /** The same for how dressed up it is. */
  dressThan?: number;
  /** 1 dressier, -1 more relaxed. */
  dress: number;
  /** Something else than what was shown. */
  other: boolean;
  /** Same outfit, but change this one piece. */
  swap?: Item['category'];
  /** Pieces that must be in it ("with my loafers"). */
  keep: Item[];
  /** "Give me five outfits." */
  count?: number;
}
/** What "no X" leaves out. "No heels" is every pair, also when one is simply called "Heels", and "no prints" goes by the names. */
const PRINTS: [RegExp, string, RegExp][] = [
  [/\bstrip(?:es?|ed|y)\b/, 'stripes', /\bstrip|\bbreton/i],
  [/\b(?:prints?|printed|patterns?|patterned|busy)\b/, 'prints', /\bstrip|\bbreton|\bplaid|\bcheck|\bfloral|\bprint|\bgraphic|\bband (?:tee|t)|\bhawaiian|\bleopard|\bcamo|\bpolka|\btie[- ]?dye|\bpaisley|\btartan|\bgingham|\bargyle/i],
  [/\bflorals?\b|\bflowers\b/, 'florals', /\bfloral|\bflower|\bhawaiian/i],
  [/\b(?:plaid|checks|checked|tartan)\b/, 'plaid', /\bplaid|\bcheck|\btartan|\bgingham|\bflannel/i],
  [/\blogos?\b|\bgraphics?\b/, 'logos', /\blogo|\bgraphic|\bband (?:tee|t)|\bjersey/i],
];
const ruledOut = (said: string, closet: Item[]) => {
  const x = said.replace(/ (?:please|today|tonight|this time|thanks)$/, '');
  const print = PRINTS.find(([re]) => re.test(x));
  if (print && x.trim().split(' ').length <= 4) return { word: print[1], hit: (i: Item) => print[2].test(i.name) };
  const kind = /^(?:any |more |the )*([a-z]+s)$/.exec(x.trim())?.[1];
  const all = kind && WORDS.find(([re]) => re.test(kind));
  // "No wool" is worth hearing from someone who owns none, too.
  const cloth = /^(?:any |more |the )*(wool|leather|suede|silk|satin|linen|velvet|denim|polyester|cashmere|fur|lace|corduroy|sequins)$/.exec(x.trim())?.[1];
  return all ? { word: all[1], hit: all[2] } : meant(x, closet) ?? (cloth ? { word: cloth, hit: (i: Item) => i.name.toLowerCase().includes(cloth) } : undefined);
};

const NO_WISH: Wish = { without: [], warm: 0, dress: 0, other: false, keep: [] };

const LEAVE_OUT = /\b(?:(?:can(?:'t|not| not)|won't|never|hate to|refuse to) (?:wear|stand|do)(?! a thing)|allergic to|allergy to|without|(?:anything|everything) but|no|not|minus|lose|drop|skip|except|hate|instead of|take off|remove|ditch|don.?t (?:like|want|have)(?: to wear)?)\s+((?:(?!\bbut\b|\bwith\b|\bsomething\b)[^.,;!?])+)/g;
/** These start a new question even when they also carry a wish ("what should I wear to work, no jeans"). */
const NEW_ASK = /\b(what|which) (should|can|could|do|shall|would|to|am|goes|have)\b|\bwear (to|for)\b|\bplan\b|\bpack(ing)?\b|\btrip\b|\bbuy\b|\bshop|\bcheap|\bways to wear\b|\bstyle my\b|\bbudget\b|\$\d|^(hi|hey|hello|thanks?)\b/;

export function wishIn(question: string, closet: Item[]): Wish & { any: boolean; rest: string } {
  const q = question.toLowerCase().replace(/’/g, "'").replace(/\b(do|does|is|are|was|ca|wo)nt\b/g, "$1n't");
  const without: Wish['without'] = [];
  const rest = q.replace(LEAVE_OUT, (all, phrase: string) => {
    // "Not sure which shoes" and "no idea what top" ask about a piece; they don't rule it out.
    if (/^(sure|idea|clue|certain)\b|\b(what|which|how|if|whether)\b/.test(phrase)) return all;
    const found = phrase.split(/\s+(?:or|and)\s+/).map((x) => ruledOut(x, closet)).filter((x): x is Wish['without'][number] => !!x).map((x) => (x.word === 'jacket' ? { ...x, hit: (i: Item) => i.category === 'outerwear' } : x.word === 'brown' ? { ...x, hit: (i: Item) => ['Brown', 'Tan', 'Rust'].includes(colorName(i.color)) || x.hit(i) } : x));
    without.push(...found);
    return found.length ? ' ' : all;
  });
  // "Modest", "nothing revealing": leave out what shows a lot of skin.
  if (/\bmodest(?:ly)?\b|\bhijab|\bcover(?:s|ed|ing)? (?:up\b|my (?:arms|shoulders|legs|knees|skin))|\bnot (?:too )?revealing\b|\bnothing revealing\b|\bconservative\b/.test(rest))
    without.push({ word: 'bare skin', hit: (i: Item) => i.shape === 'shorts' || (i.category !== 'shoes' && /\b(?:mini|slip|sun ?dress|sundress|crop|tank|cami|strapless|sleeveless|halter|backless)\b/i.test(i.name)) } as Meant);
  // "My camel coat is at the cleaners": it can't be worn today.
  for (const m of rest.matchAll(/\bmy ([a-z' -]+?) (?:is|are|got|has|have) (?:(?:still|currently|all|been) )?(?:at the (?:cleaners?|dry|tailor)|in the (?:wash|laundry)|being |dirty|stained|ripped|torn|wet|lost|missing|broken|ruined)/g)) {
    const gone = meant(m[1], closet);
    if (gone) without.push(gone);
  }
  const cold = /\bwarmer\b|\bcozier\b|\bcosier\b|(not|isn't) (that )?warm|too cold|\bfreezing\b|(it's|its|be|really|so) cold\b|\bsomething warm\b/.test(rest);
  const hot = /\bcooler\b|\blighter\b|too (warm|hot|heavy)|(it's|its|be|really|so) hot\b/.test(rest);
  const up = /\bdressier\b|\bsmarter\b|\bfancier\b|\bnicer\b|\bsexier\b|more (formal|elegant|dressy|dressed)|too casual/.test(rest);
  const down = /\bcasual(?:ly)?\b(?<!too casual)|more (relaxed|comfortable|comfy|chill)|too (formal|dressy|fancy|smart|much)|\bcomfier\b|less (formal|dressy|fancy)/.test(rest);
  const change = rest.match(/\b(?:different|other|another|new|change|swap|switch)(?: out)?(?: the| my)?\s+([a-z -]+)/);
  const slot = change && WORDS.find(([re]) => re.test(change[1]));
  const swap = slot ? closet.find(slot[2])?.category : undefined;
  const other = !swap && /\b(something|anything|someone|what) else\b|\banother\b|\bdifferent\b|\bother (options?|ideas?|looks?|outfits?)\b|\bmore (options|ideas|looks|outfits)\b|^(and |just )?one more( please)?$|\bnot (this|that|these|those|it)\b|don't like|\bnone of (them|those|these)\b|hate (it|them|those|these|that|this)|try again|^(?:so |ok |and )?(?:what|now what)(?: then| now)?[\s!.?]*$|^(again|next|more|nah|nope|no)[\s!.]*$/.test(rest);
  const withIt = rest.match(/\b(?:with|wear|style|around|using|use|pair) (?:my|the|some|a )\s*([a-z' -]+)/) ?? rest.match(/\b(?:what|how) about (?:my |the |some |a )?(?!shoes\b|tops?\b|bottoms?\b)([a-z' -]+)/) ?? rest.match(/\b(?:want to|wanna|like to|gonna|going to) wear ([a-z' -]+)/);
  const bareWith = withIt ? undefined : rest.match(/^\s*(?:and |ok |but |now )?(?:with|add|and|plus) (?:an? |some |my |the )([a-z' -]+?)[.!? ]*$/) ?? rest.match(/^\s*(?:and |ok |but |now )?(?:with|add) ([a-z' -]+)$/);
  if (/\b(?:flat|flatter|comfortable|comfier|comfy|sensible|walking) shoes\b|\bmy feet hurt\b|\bwalk(?:ing)? (?:to|home|there|everywhere|around|a lot)\b|\bon foot\b/.test(rest) && closet.some((i) => i.category === 'shoes' && i.shape !== 'heels')) without.push(meant('heels', [])!);
  if (/\bfewer (pieces|things|items)\b|\bsimpler\b|\bless stuff\b|\bminimal\b|\btoo many (pieces|things)\b/.test(rest)) without.push(meant('accessories', [])!);
  const many = /\b([2-6]|two|three|four|five|six) (?:different |new |more |good )?(?:outfits|looks|ideas|options|fits)\b/.exec(rest)?.[1];
  const named = [...closet].sort((a, b) => b.name.length - a.name.length).find((i) => rest.includes(i.name.toLowerCase()) && !without.some((x) => x.hit(i)));
  // "With my black tee and olive shorts" names two pieces: at most one for each spot.
  const kept: Item[] = named ? [named] : [];
  const asks = withIt ?? bareWith;
  if (asks && !swap)
    for (const bit of asks[1].split(/\s+and\s+(?:my |the |some |a )?/)) {
      const it = closet.filter((i) => !i.away).find(meant(bit, closet)?.hit ?? (() => false));
      if (it && !kept.some((x) => x.category === it.category)) kept.push(it);
    }
  // "A dress outfit", "I want to wear a skirt": one of those has to be in it.
  const wants = !kept.length && !swap ? (/\b(?:a|an|my|some) ([a-z]+(?: [a-z]+)?) (?:outfit|look|fit)s?\b/.exec(rest) ?? /\b(?:want|like|love|going|feel like|in the mood) (?:to wear |wearing |for )(?:a |an |my |some )?([a-z]+(?: [a-z]+)?)\s*[?!.]*(?:$| (?:today|tomorrow|tonight|to|for))/.exec(rest))?.[1] : undefined;
  if (wants && WORDS.some(([re]) => re.test(wants))) {
    const hit = meant(wants, closet);
    const now = currentSeason();
    const ones = closet.filter((i) => !i.away && hit?.hit(i));
    const fit = ones.filter((i) => !i.seasons.length || i.seasons.includes(now));
    const from = fit.length ? fit : ones;
    if (from.length) kept.push(from[Math.floor(Math.random() * from.length)]);
  }
  const w: Wish = { ...(many ? { count: /\d/.test(many) ? Number(many) : NUMBER.indexOf(many) } : {}), without, warm: cold ? 1 : hot ? -1 : 0, dress: up ? 1 : down ? -1 : 0, other, swap, keep: kept };
  return { ...w, rest, any: !!(without.length || w.warm || w.dress || other || swap || kept.length) };
}

/** The occasion asked about. "Work, but not too formal" is about work: how dressy it should be is a separate wish. */
const occasionIn = (q: string) => {
  const plain = q.toLowerCase().replace(/\b(?:too|less|more|very|so|that|not) (?:formal|smart|dressy|fancy|casual)\b/g, ' ');
  return OCCASIONS.find(([re]) => re.test(plain))?.[1];
};

const SMALL_TALK = /^((thanks?|thank you|ok|okay),? )?(bye+|goodbye|good ?night|see (you|ya)( later| soon)?|later)[\s!.]*$|^(ok(ay)?|cool|nice|great|love it|perfect|yes|yeah|thanks?( you| u)?( so much| a lot)?|thx|ty|cheers)[\s!.]*$/;

/** "Boots are", but "a dress is". */
const many = (name: string) => /s$/.test(name) && !/(?:dress|sundress|ss)$/i.test(name);

/** "What about dinner there" or "do I need a jacket", after planning a trip: say where. */
function onTrip(question: string, history: AssistantTurn[]): string {
  const q = question.toLowerCase();
  if (!/\bthere\b|\b(?:do|will|should) i (?:need|bring|pack|take)\b/.test(q) || climateOf(q)) return question;
  const n = history.slice(-8).map((t) => t.actions?.some((a) => a.type === 'go' && a.to === 'pack')).lastIndexOf(true);
  const place = n > 0 ? placeOf(history.slice(-8)[n - 1].content) : undefined;
  if (!place) return question;
  const asks = question.replace(/^(?:and |ok |so )*(?:what|how) about (?:for )?/i, 'what should i wear to ').replace(/[?.! ]+$/, '');
  return /\bthere\b/i.test(asks) ? asks.replace(/\bthere\b/i, `in ${place}`) : `${asks} in ${place}`;
}

/** "Make Monday casual" or "swap Friday" about the week just planned: that day changes and the others stay. */
function oneDay(question: string, history: AssistantTurn[], pool: Item[], base: AssistantTurn, seed: number): AssistantTurn | undefined {
  const week = [...history].reverse().find((t) => t.outfits?.length);
  const plans = week?.actions?.filter((a) => a.type === 'plan') ?? [];
  const q = question.toLowerCase();
  const day = weekdayIn(q);
  if (!week?.outfits || week.outfits.length < 2 || plans.length !== week.outfits.length) return undefined;
  if (/^(?:ok |okay |yes |perfect |great |looks good )*(?:(?:save|plan|keep|do|schedule) (?:it|them|that|this|all|all of (?:them|it)|the (?:whole )?week)(?: all)?|looks good|perfect)[\s!.]*$/.test(q))
    return { ...base, content: 'Tap “Plan all” and the whole week is set.', outfits: week.outfits, actions: plans };
  if (!day || q.split(' ').length > 9) return undefined;
  const at = plans.findIndex((a) => a.type === 'plan' && a.day === day);
  if (at < 0) return undefined;
  const w = wishIn(question, pool);
  const other = /\b(?:swap|change|switch|redo|replace|different|another|don'?t like|not)\b/.test(q);
  // Friday was the wedding: "make Friday darker" is still a wedding.
  const clause = history.filter((t) => t.role === 'user').reverse().flatMap((t) => t.content.toLowerCase().split(/[,;.]|\band\b|\bthen\b/).filter((c) => (/\b(?:today|tonight)\b/.test(c) ? dayKey() : weekdayIn(c)) === day)).find((c) => occasionIn(c));
  const occasion = w.dress < 0 ? 'casual' : occasionIn(q) ?? (clause && !w.dress ? occasionIn(clause) : undefined);
  if (!w.any && !other && !occasionIn(q) && !sceneIn(question).color) return undefined;
  const shown = week.outfits.map((o) => o.itemIds);
  const { looks } = looksFor(pool.filter((i) => !w.without.some((x) => x.hit(i))), occasion, seed, { ...w, than: undefined }, w.keep, shown, { season: currentSeason(), ...sceneIn(question) });
  const name = new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' });
  if (!looks.length) return { ...base, content: `I can’t make that work for ${name} with what you own. Try changing something else.` };
  // It's as cold on Monday as it was a moment ago: a day that had a coat keeps one when it can.
  const coat = (ids: string[]) => ids.some((id) => pool.find((i) => i.id === id)?.category === 'outerwear');
  const look = (coat(shown[at]) && looks.find((o) => coat(o.items.map((i) => i.id)))) || looks[0];
  const itemIds = look.items.map((i) => i.id);
  return {
    ...base,
    content: `${name} is changed, the other days stay. ${describe(look, true)}`,
    outfits: week.outfits.map((o, n) => (n === at ? { ...o, itemIds } : o)),
    actions: plans.map((a, n) => (n === at ? { ...a, itemIds } : a)) as AssistantTurn['actions'],
  };
}

/** "Do I need a jacket in Miami?" */
function coatThere(q: string, pool: Item[], base: AssistantTurn): AssistantTurn | undefined {
  const ask = /\b(?:do|will|should) i (?:really )?(?:need|bring|pack|take) (?:a |an |my |any )?(?:\w+ )?(jackets?|coats?|sweaters?|hoodies?|layers?)\b/.exec(q)?.[1];
  const climate = ask && !/\bbuy|\bnew\b/.test(q) ? climateOf(q) : undefined;
  if (!climate) return undefined;
  const layers = pool.filter((i) => i.category === 'outerwear' || i.shape === 'knit' || i.shape === 'hoodie').sort((a, b) => warmth([a]) - warmth([b]));
  if (climate === 'summer') {
    const light = layers.find((i) => i.category === 'outerwear' && i.shape !== 'coat') ?? layers.find((i) => i.shape !== 'coat');
    return { ...base, content: `Just one light layer for the evening and the cold air conditioning${light ? `, like your ${light.name.toLowerCase()}` : ''}. Leave the winter coat at home.`, ...(light ? { pieces: [light.id] } : {}) };
  }
  const warm = [...layers].reverse()[0];
  return { ...base, content: warm ? `Yes, your warmest. Take the ${warm.name.toLowerCase()} and wear it on the way, so it doesn’t fill your bag.` : 'Yes, and you don’t own a warm one yet.', ...(warm ? { pieces: [warm.id] } : {}) };
}

/** "How much?", "which one is best?" or "what color?" about the last thing shown, whatever that was. */
function aboutThat(question: string, history: AssistantTurn[], ctx: AssistantContext): AssistantTurn | undefined {
  const q = question.toLowerCase().replace(/’/g, "'").replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:and|ok|okay|so|but|yes|yeah|well) )+/, '');
  if (!q || q.split(' ').length > 7) return undefined;
  const base: AssistantTurn = { role: 'assistant', content: '', source: 'device', at: Date.now() };
  const talked = history.filter((t) => t.role === 'user').slice(-3).map((t) => t.content);
  const said = history[history.length - 1];
  if (!said?.outfits?.length && !said?.picks?.length) {
    if (/^(?:give|show) me (?:an? |some )?examples?$|^(?:for example|like what|with what i (?:own|have)|show me)$/.test(q)) {
      const kind = [...talked].reverse().map((t) => /\b(smart casual|business casual|black tie|formal|streetwear|preppy|old money|minimal(?:ist)?|cocktail|casual)\b/i.exec(t)?.[1]).find(Boolean);
      return localAnswer(kind ? `${kind} outfit` : 'what should i wear today', ctx, undefined, []);
    }
  }
  const last = [...history].reverse().find((t) => t.role === 'assistant' && (t.outfits?.length || t.picks?.length || t.pieces?.length));
  if (!last) return undefined;
  const no = standing(question, history, ctx.wardrobe);
  const left = ctx.wardrobe.filter((i) => !no.some((x) => x.hit(i)));
  const again = (t: string) => localAnswer(t, canDress(left.filter((i) => !i.away)) ? { ...ctx, wardrobe: left } : ctx, undefined, []);
  const picks = (last.picks ?? []).map((p) => ctx.lookup(p.itemId)).filter((i): i is Item => !!i);
  const nth = /^(?:the |i like the |i want the )?(first|second|third|last|1st|2nd|3rd)(?: one)?$/.exec(q)?.[1];
  const best = /^(?:which|what)(?: one)?(?:'s| is| do you| would you| should i)? ?(?:the )?(?:best|better|like(?: more| most| best)?|recommend|pick|get|buy|your favou?rite)(?: one)?$/.test(q);
  if (picks.length && (nth || best)) {
    const at = nth ? { first: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2 }[nth] ?? picks.length - 1 : 0;
    const it = picks[at];
    if (!it) return { ...base, content: `There ${picks.length === 1 ? 'is only one' : `are only ${picks.length}`} here. Say “something else” and I’ll look for more.` };
    return { ...base, content: `The ${it.name.toLowerCase()}${best ? `. ${many(it.name) ? 'They make' : 'It makes'} the most of what you already own` : ', good eye'}. Tap ${many(it.name) ? 'them' : 'it'} to see ${many(it.name) ? 'them' : 'it'} with your clothes.`, picks: [last.picks![at]], followUps: ['What would it go with?', 'Something cheaper'] };
  }
  if (picks.length && /^(?:save|keep|like|love|heart) (?:it|this|that|them)$|^i (?:like|love|want) (?:it|this|that|them)$/.test(q))
    return { ...base, content: `Tap the heart on the ${picks[0].name.toLowerCase()} and it’s kept in your wishlist, in Shop.`, picks: [last.picks![0]] };
  if (picks.length && /^(?:not|no) (?:that|this|those|these|it)(?: one)?$|^(?:i )?(?:don't|dont) like (?:it|that|them|those|any)$/.test(q)) return localAnswer('something else', ctx, undefined, history);
  const trip = last.actions?.find((a) => a.type === 'go' && a.to === 'pack');
  if (trip && /^why\b|^are you sure/.test(q)) return { ...base, content: 'Every piece in it goes with most of the others, so few things make many outfits and your bag stays light.', actions: [trip] };
  if (trip && /^(?:save|keep) (?:it|this|that)$|^(?:perfect|looks good|great)$/.test(q)) return { ...base, content: 'Open it once and it stays in Outfits, under Trip. Tick things off there as you pack.', actions: [trip] };
  if (trip) return { ...base, content: 'Tell me what to leave out, like “no boots”, or what you’ll do there, like “one nice dinner”, and I’ll pack it again.', actions: [trip] };
  const ids = last.outfits?.[0]?.itemIds ?? last.pieces ?? [];
  const items = ids.map(ctx.lookup).filter((i): i is Item => !!i);
  if (!picks.length && /^(?:how much|what does it cost|price)(?: (?:is|are|does|do) (?:it|that|this|they)(?: cost)?)?$/.test(q))
    return items.every((i) => ctx.wardrobe.some((w) => w.id === i.id)) ? { ...base, content: 'Nothing. You already own all of it.' } : undefined;
  if (/^(?:in )?(?:what|which) colou?rs?(?: (?:is it|are they|should i (?:wear|get|pick)|goes with (?:it|this|that)))?$/.test(q)) {
    const names = [...new Set((picks.length ? ctx.wardrobe : items).map((i) => colorName(i.color).toLowerCase()))];
    if (names.length) return { ...base, content: picks.length ? `One that goes with what you own: you have a lot of ${list(names.slice(0, 3))}. A calm color next to those works with the most outfits.` : `${list(names.slice(0, 4)).replace(/^[a-z]/, (l) => l.toUpperCase())}. Want one more? Keep it small, like a scarf or a hat.`, followUps: picks.length ? undefined : ['More colorful', 'Something neutral'] };
  }
  const day = /^(?:plan (?:it|this|that) (?:for|on)|swap|change|what about|for) (monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)$/.exec(q)?.[1];
  if (day) return again(`what should i wear on ${day}`.replace('on tomorrow', 'tomorrow'));
  const days = /^for (?:the next )?([2-6]|two|three|four|five|six|a) (?:days|week)$/.exec(q)?.[1];
  if (days) return again('plan my week');
  const shade = /^(?:in |the |some |maybe )*([a-z]+)(?: ones?| things?)?$/.exec(q)?.[1];
  if (shade && last.outfits?.length && colorsIn(shade).length) return localAnswer(`something ${shade}`, ctx, undefined, history);
  return undefined;
}

/** What they ruled out since they last asked for something new. */
function standing(question: string, history: AssistantTurn[], closet: Item[]): Meant[] {
  const fresh = (t: string) => {
    const q = t.toLowerCase();
    return q.split(' ').length > 2 && !/^(?:and|but|ok|what about|how about|what if|its|it's|for|no|not|without|plan it|plan the|plan that|make|swap|change)\b/.test(q) && (NEW_ASK.test(q) || !!occasionIn(q));
  };
  const now = wishIn(question, closet);
  if (fresh(question)) return [];
  const no: Meant[] = [];
  for (const t of [...history].filter((x) => x.role === 'user').slice(-8).reverse()) {
    const w = wishIn(t.content, closet);
    // "With boots" later on beats "no boots" before it.
    no.push(...w.without);
    if (w.keep.length) break;
    if (fresh(t.content)) break;
  }
  return no.filter((x) => !now.keep.some(x.hit));
}

export const LOST = /^That one’s beyond me/;
const NOD = /^(?:Good to know|That one’s beyond me|Good\. What’s next|Nice)/;

/** The question a change refers to, plus everything asked to change since. */
function thread(question: string, history: AssistantTurn[], closet: Item[]) {
  const now = wishIn(question, closet);
  const tint = sceneIn(question).color && question.split(' ').length <= 6;
  if ((!now.any && !tint) || NEW_ASK.test(question.toLowerCase())) return undefined;
  const wishes: Wish[] = [now];
  const shown: string[][] = [];
  const texts: string[] = [];
  let start: string | undefined;
  let aside = 0;
  for (let n = history.length - 1; n >= 0; n--) {
    const t = history[n];
    if (t.role === 'assistant') {
      shown.push(...(t.outfits ?? []).map((o) => o.itemIds));
      continue;
    }
    if (SMALL_TALK.test(t.content.toLowerCase())) continue;
    const answered = history[n + 1]?.role === 'assistant' && !!history[n + 1].outfits?.length;
    const w = wishIn(t.content, closet);
    const change = w.any && !NEW_ASK.test(t.content.toLowerCase());
    // "Why this one?" in between doesn't change the subject.
    if (!change && !answered && /^(but )?why\b/.test(t.content.toLowerCase())) continue;
    // The talk moved on to something without outfits: there is nothing to change.
    // A remark that only got a nod ("Good to know") is not a new subject.
    if (!change && !answered && NOD.test(history[n + 1]?.content ?? '')) {
      texts.push(t.content);
      continue;
    }
    // "What about shoes?" got a word of advice, not a new outfit: still the same evening.
    if (!change && !answered && t.content.split(' ').length <= 5 && !history[n + 1]?.picks?.length && !history[n + 1]?.pieces?.length && !NEW_ASK.test(t.content.toLowerCase()) && aside++ < 2) continue;
    if (!change && !answered) break;
    texts.push(t.content);
    wishes.unshift(w);
    start = t.content;
    if (!change) break;
  }
  if (start === undefined || !shown.length) return undefined;
  const last = <K extends 'warm' | 'dress'>(k: K) => [...wishes].reverse().find((w) => w[k])?.[k] ?? 0;
  const without = wishes.flatMap((w) => w.without);
  // Asking for a piece brings it back, even if it was left out earlier.
  const left = without.filter((x) => now.without.includes(x) || !now.keep.some(x.hit));
  const keep = [...new Map(wishes.flatMap((w) => w.keep).map((i) => [i.category, i])).values()].filter((i) => !left.some((x) => x.hit(i)) && i.category !== now.swap);
  const latest = [...history].reverse().find((t) => t.outfits?.length)!.outfits![0].itemIds;
  // The weather or color from the first question still counts, unless they just gave another.
  // ("With white shoes" is about the shoes, so the outfit stays the color it was.)
  const said = [...texts.reverse(), ...(now.keep.length ? [] : [question])].map(sceneIn);
  const scene: Scene = Object.assign({}, ...said.map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v))));
  return { start, scene, now, latest, shown, wish: { without: left, warm: last('warm'), dress: last('dress'), other: now.other, swap: now.swap, keep } as Wish };
}

/** "Warmer, and no coat." */
function changed(w: Wish): string {
  const bits = [
    ...(w.warm ? [w.warm > 0 ? 'warmer' : 'lighter'] : []),
    ...(w.dress ? [w.dress > 0 ? 'dressier' : 'more relaxed'] : []),
    ...(w.other ? ['something different'] : []),
    ...(w.swap ? [`a different ${w.swap === 'outerwear' ? 'layer' : w.swap === 'shoes' ? 'pair of shoes' : w.swap}`] : []),
    ...(w.keep.length && !w.other ? [`with the ${w.keep[0].name.toLowerCase()}`] : []),
    ...(w.without.length ? [`no ${[...new Set(w.without.map((x) => x.word))].join(' or ')}`] : []),
  ];
  const text = list(bits);
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}. ` : '';
}

/** Two changes worth offering next: never one that was already made. */
const tweaks = (w: Wish = NO_WISH, occasion?: Style) => [
  ...(!w.warm ? [currentSeason() === 'summer' ? 'Something lighter' : 'Something warmer'] : !w.dress && occasion !== 'formal' ? ['Something dressier'] : []),
  'Something else',
];

/** Least-worn pieces first: never worn, then longest since worn. */
const leastWorn = (pool: Item[]) =>
  [...pool].filter((i) => i.category !== 'accessory').sort((a, b) => (a.worn ?? 0) - (b.worn ?? 0) || (a.lastWorn ?? 0) - (b.lastWorn ?? 0));

function rediscover(pool: Item[], n: number) {
  const out: { item: Item; look: ScoredOutfit }[] = [];
  for (const item of leastWorn(pool)) {
    if (out.length >= n) break;
    const look = generateOutfits(pool, { lock: [item], limit: 1, season: currentSeason() })[0] ?? generateOutfits(pool, { lock: [item], limit: 1 })[0];
    if (look) out.push({ item, look });
  }
  return out;
}

const canDress = (pool: Item[]) =>
  pool.some((i) => i.category === 'dress') || (pool.some((i) => i.category === 'top') && pool.some((i) => i.category === 'bottom'));

/** Saturday and Sunday coming up (or today, if it is one), with Friday in front when three were asked for. */
function weekendDays(n: number): string[] {
  const d = new Date();
  const sunday = (7 - d.getDay()) % 7;
  return Array.from({ length: n }, (_, k) => sunday - (n - 1) + k)
    .filter((x) => x >= 0)
    .map((x) => dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + x)));
}

/** Coats and jackets that stop wind but not a freezing day. */
const THIN = /\b(?:trench|denim|leather|blazer|bomber|windbreaker|rain|jean|anorak|overshirt|shacket)\b/i;

/** "The next 3 days", "4 outfits for work": how many days to fill. Five when nobody says. */
const howMany = (q: string): number => {
  const n = /\b(?:next|coming|following|plan|for) (?:the )?(?:next )?(\d|two|three|four|five|six|seven) days\b/.exec(q)?.[1];
  return n ? Math.min(7, Math.max(2, Number(n) || ['two', 'three', 'four', 'five', 'six', 'seven'].indexOf(n) + 2)) : /\b(?:whole|entire|full|all) week\b|\bseven days\b/.test(q) ? 7 : 5;
};

/** "I have a wedding Friday and a hike Saturday": two days, two plans, so an outfit for each. */
function eachDay(question: string, ctx: AssistantContext, base: AssistantTurn): AssistantTurn | undefined {
  const q = question.replace(/’/g, "'");
  if (/\b(?:or|not|except|instead|between|from|until|till|to) (?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\btrip\b|\bpack/i.test(q)) return undefined;
  const parts = q.split(/\s*(?:[,;.]|\band then\b|\bthen\b|\band\b|\bplus\b)\s+/i).filter(Boolean);
  const on = parts.map((p) => (/\b(?:today|tonight)\b/i.test(p) ? dayKey() : weekdayIn(p.toLowerCase())));
  // "Work Monday and Tuesday": the second day is work too.
  const plans = parts.map((p, n) => ({ part: n && /^(?:on )?[a-z]+day$/i.test(p.trim()) ? `${parts[n - 1].replace(/\b(?:on )?[a-z]+day\b/i, '').trim()} ${p}` : p, day: on[n] })).filter((p): p is { part: string; day: string } => !!p.day);
  // Every day needs its own event, and nothing else may be left hanging between them.
  if (plans.length < 2 || plans.length > 5 || new Set(plans.map((p) => p.day)).size < plans.length || parts.length > plans.length + 1) return undefined;
  if (plans.some((p) => !occasionIn(p.part.toLowerCase()))) return undefined;
  const used: string[] = [];
  const days = plans.flatMap(({ part, day }) => {
    const said = answerTo(`what should i wear for ${part.replace(/^.*?\b(?:i have|i've got|i got|there's|there is|got|have) /i, '').replace(/^(?:on )?(\w+day|tomorrow|tonight|today) (?:is|i have|i'm going to|for)? ?/i, (_, d) => `${d} `)}`, ctx);
    const look = said.outfits?.find((o) => !used.includes([...o.itemIds].sort().join())) ?? said.outfits?.[0];
    if (!look) return [];
    used.push([...look.itemIds].sort().join());
    return [{ day, itemIds: look.itemIds, name: day === dayKey() ? 'Today' : new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' }) }];
  });
  if (days.length < plans.length) return undefined;
  days.sort((a, b) => a.day.localeCompare(b.day));
  return {
    ...base,
    content: `One for ${list(days.map((d) => d.name.replace('Today', 'today')))}. Plan the ones you like, or all of them at once.`,
    outfits: days.map((d) => ({ title: d.name, itemIds: d.itemIds })),
    actions: days.map((d) => ({ type: 'plan' as const, label: `Plan ${d.name === 'Today' ? 'today' : d.name.slice(0, 3)}`, day: d.day, itemIds: d.itemIds })),
  };
}

const isWeek = (q: string) => (/(?<!\b(?:last|per|times a|twice a|once a|days a|nights a) )\bweek(?!end)/.test(q) || (/\bplan(ner|ning)?\b/.test(q) && !weekdayIn(q) && !/\b(today|tonight|weekend)\b/.test(q)) || /\bnext (?:\d|two|three|four|five|six|seven) days\b/.test(q)) && !/wear.*today/.test(q);

function weekAnswer(pool: Item[], occasion: Style | undefined, seed: number, base: AssistantTurn, lead = '', w: Wish = NO_WISH, on?: string[], many = 5): AssistantTurn {
  const week = weekOf(pool, occasion, seed, on?.length ?? many, w);
  const days = on ?? week.map((_, n) => {
    const d = new Date();
    d.setDate(d.getDate() + n + 1);
    return dayKey(d);
  });
  const wd = (k: string, style: 'long' | 'short') => new Date(`${k}T12:00`).toLocaleDateString('en-US', { weekday: style });
  return {
    ...base,
    content:
      week.length > 1
        ? `${lead}A different outfit for ${on ? list(week.map((_, n) => wd(days[n], 'long'))) : `each of the next ${week.length} days`}. Plan the ones you like, or all of them at once.`
        : 'You have enough for one outfit so far. Add a few more pieces and I can fill the week.',
    outfits: week.map((o, n) => ({ title: wd(days[n], 'long'), itemIds: o.items.map((i) => i.id) })),
    actions: week.map((o, n) => ({ type: 'plan' as const, label: `Plan ${wd(days[n], 'short')}`, day: days[n], itemIds: o.items.map((i) => i.id) })),
  };
}

/** Answers "something warmer", "without the coat" or "different shoes" about the outfits already on screen. */
function change(t: NonNullable<ReturnType<typeof thread>>, all: Item[], base: AssistantTurn, seed: number): AssistantTurn {
  const w = t.wish;
  const q = t.start.toLowerCase();
  const pool = all.filter((i) => !w.without.some((x) => x.hit(i)));
  const before = t.latest.map((id) => all.find((i) => i.id === id)).filter((i): i is Item => !!i);
  const nothing = (why: string): AssistantTurn => ({ ...base, content: why, followUps: ['Something else', 'What should I wear today?'] });
  if (!canDress(pool)) return nothing(`${changed({ ...NO_WISH, without: w.without })}That doesn’t leave enough for an outfit. Add another piece, or change something else.`);
  // What they just asked for first; the older changes still count, they just aren't repeated.
  const lead = changed(t.now);
  const asked = occasionIn(t.now.rest) ?? occasionIn(q);
  if (isWeek(q) && !w.swap) return weekAnswer(pool, asked, seed, base, lead, w);

  const occasion = w.dress < 0 ? (asked === 'formal' ? 'smart' : 'casual') : asked;
  let lock = w.keep.filter((i) => pool.includes(i));
  let from = pool;
  let single = '';
  if (w.swap) {
    // Only that one spot changes: no new coat or bag comes along.
    const worn = new Set(before.map((i) => i.category));
    // There are no trousers to swap on a jumpsuit: a top and bottom take its place.
    const whole = before.find((i) => i.category === 'dress');
    if (whole && (w.swap === 'top' || w.swap === 'bottom')) {
      worn.delete('dress');
      worn.add('top').add('bottom');
      lock = lock.filter((i) => i.category !== 'dress');
      single = `The ${SHAPES[whole.shape].label.toLowerCase()} is one piece, so here’s a top and bottom instead. `;
    }
    from = pool.filter((i) => (i.category === w.swap ? !t.latest.includes(i.id) : worn.has(i.category)));
    if (!from.some((i) => i.category === w.swap)) return nothing(`That’s the only ${w.swap === 'shoes' ? 'pair of shoes' : w.swap === 'outerwear' ? 'layer' : w.swap} you have for this.`);
    const same = before.filter((i) => i.category !== w.swap && !(single && i.category === 'dress') && pool.includes(i));
    lock = [...same, ...lock.filter((i) => !same.some((x) => x.category === i.category))];
  }
  const than = t.now.warm ? warmth(before.filter((i) => pool.includes(i))) : undefined;
  const { looks } = looksFor(from, occasion, seed, { ...w, than, dressThan: t.now.dress ? dressiness({ items: before.filter((i) => pool.includes(i)) }) : undefined }, lock, t.shown, t.scene);
  if (!looks.length) return nothing('I can’t make that work with what you own. Try changing something else.');
  const day = weekdayIn(q);
  const ids = looks.map((o) => o.items.map((i) => i.id));
  // Asked for warmer, but there is nothing warmer to give: say so.
  const short = t.now.warm > 0 && warmth(looks[0].items) <= warmth(before);
  const plain = t.now.dress > 0 && dressiness(looks[0]) <= dressiness({ items: before }) + 0.01;
  // "She loves red": say whether there is any, not just what is in it.
  const color = !t.now.any && t.scene.color ? setting({ color: t.scene.color }, looks[0]) || `With ${t.scene.color.word} in it. ` : '';
  const start = short || plain
    ? `${changed({ ...t.now, warm: short ? 0 : t.now.warm, dress: plain ? 0 : t.now.dress })}${short ? 'That’s about as warm as this gets. ' : ''}${plain ? 'That’s the dressiest you have for this. ' : ''}`
    : single || lead || color;
  return {
    ...base,
    content: `${start}${describe(looks[0], !!start)}`,
    outfits: ids.map((itemIds, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds })),
    actions: [day ? { type: 'plan', label: `Plan the first for ${new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' })}`, day, itemIds: ids[0] } : { type: 'wear', label: 'Wearing the first today', itemIds: ids[0] }],
    followUps: tweaks(w, asked),
  };
}

/** How someone feels or how much time they have changes the first sentence, not the clothes. */
const MESSY = /\b(?:paint(?:ing)? (?:my|the|a|our)|moving (?:day|house|apartments?|furniture)|gardening|yard ?work|clean(?:ing)? (?:the|my|out the) (?:house|garage|apartment|kitchen|car)|deep clean|fixing (?:my|the) car|cooking class|pottery|barbecue ribs|mud(?:dy)?|(?:the|a|at) (?:farm|barn|stables?|warehouse|construction site|dog park)|horse ?(?:back )?riding|pumpkin patch|apple picking|crawfish boil)\b/;
/** Not for a messy day: hard to wash, or shows everything. */
const PRECIOUS = (i: Item) => (i.category !== 'shoes' && /leather/i.test(i.name)) || /silk|satin|cashmere|wool|cable|suede|linen|velvet/i.test(i.name) || ['blazer', 'coat', 'dress', 'heels', 'dressShoes', 'blouse', 'jewelry', 'watch', 'scarf', 'tie'].includes(i.shape) || (i.category === 'top' && /white|cream|ivory/i.test(`${i.name} ${colorName(i.color)}`));
const MOODS: [RegExp, string][] = [
  [MESSY, 'It’ll get messy, so nothing you’d miss. '],
  [/\bmatch(?:ing)?\b.*\bwith my (?:girl|boy)friend|\bmatching (?:outfits?|with my (?:wife|husband|partner|mom|dad|sister|brother|friend|kid|son|daughter))|\bcouples? outfits?\b/, 'Share one color between you rather than the same clothes. '],
  [/\bwhat should my (?:husband|wife|partner|boyfriend|girlfriend|date|son|daughter|mom|dad) wear\b/, 'Dress yourself first, then have them pick up one color of yours in a shirt, a tie or a scarf. '],
  [/\bbloated\b|\bmy period\b|\bcramps\b/, 'Soft waist, nothing tight. '],
  [/\bcold\b.{0,20}\bmornings?\b.*\b(?:hot|warm|warmer|sunny)\b|\b(?:hot|warm|warmer) (?:later|by noon|in the afternoon)\b|\bweather (?:is|has been) (?:so )?(?:weird|all over the place|crazy|unpredictable)\b/, 'Layers you can take off as the day warms up. '],
  [/\bconfident\b|\bconfidence\b/, 'Wear what you’d pick if nobody were looking. '],
  [/\bmy ex\b/, 'Wear what makes you stand up straight. '],
  [/\bhurry|\b(i'?m|running|am) late\b|\bwoke up late\b|\boverslept\b|(?<!walk (?:for |about )?)\b\d+ min(?:ute)?s\b(?! (?:walk|drive|bike|run|in the|outside|to walk|away))|\bquick(ly)?\b/, 'No thinking needed, just put this on. '],
  [/\blook (so |really |too )?(fat|ugly|bad|awful|terrible)\b/, 'That’s the clothes, not you. This one is easy to feel good in. '],
  [/\bfeel(ing)? (fat|ugly|bloated|gross|bad|sad|tired(?! of)|insecure|awful|sick|meh)\b|\bchill(?:ing|in)?\b|\bat home\b|\bi'?m (?:so |really |very |just )?(?:tired(?! of)|exhausted|lazy|bloated|sad|sick(?! of)|hungover)\b|\blazy (?:day|sunday|saturday|morning)\b|\bsick day\b|\bi have (?:a |the )?(?:cold|fever|flu|headache|cramps)\b|\bunder the weather\b|\bcomfy|\bcomfortable|\bcozy/, 'Comfortable first, and you’ll still look put together. '],
  [/(?<!\b(?:at|to|in|for|its|it's|is|something|kinda|be) )\blike (?:an? )?(?!that|this|these|those|it\b|wearing\b|to\b)[a-z]+ (?!(?:place|shop|bar|event|party|restaurant|thing|club|house|dinner|meeting|spot|date|trip|day|night)$)[a-z]+$|\b(?:like|dress like) an? (?!that|this)[a-z]+$|\binspired by|\baesthetic\b|\b[a-z]+core\b/, 'I can’t copy a style without the AI connection, so this is the best of your own. '],
  [/\b(?:too|so|feel(?:ing)?|kinda|a bit) (?:boring|plain|basic)\b/, 'Let’s try something else. '],
  [/\bphoto ?shoot|\b(?:family|graduation) (?:pictures|photos)\b|\bpicture day\b|\bheadshot/, 'Plain colors photograph best, so nothing busy. '],
  [/\bmosque\b|\bmasjid\b|\bjumm?u?'?ah\b/, 'Covered, loose and comfortable is best, with shoes that come off easily. '],
  [/\bbored (?:of|with) (?:my|all|everything)|\b(?:sick|tired|exhausted) of (?:my|wearing|the same)|\bsame (?:thing|outfit|clothes) (?:every|all)/, 'Here’s a mix you may not have tried. '],
  [/\bmodest(?:ly)?\b|\bhijabi?\b(?=.*\b(?:friendly|outfits?|looks?|style)\b)|\bi(?:'m| am) (?:a )?hijabi\b|\bi wear (?:a |the )?hijab|\bcover(?:s|ed|ing)? (?:up\b|my (?:arms|shoulders|legs|knees|skin))/, 'Covered and easy. '],
  [/\bpregnan|\bmaternity\b|\bpostpartum\b|\bnursing\b/, 'Soft waists and open layers are your friends right now. '],
  [/\bski(?:ing| trip| resort)?\b|\bsnowboard/, 'For the slopes you need a ski jacket and waterproof pants, and you can rent both. The rest of the day is easier. '],
  [/\bblack tie\b/, 'Black tie means a tuxedo or a long dress; you can rent one. From your closet, this comes closest. '],
  [/\b(?:stand(?:ing)?|walk(?:ing)?|on (?:my|your) feet)\b.*\ball (?:day|night)\b|\ball day on my feet\b/, 'On your feet that long, shoes come first: something flat and cushioned. '],
  [/\bnothing to wear\b|\bhate (?:all )?(?:my|these) (?:clothes|closet|wardrobe|outfits)\b/, 'You have more than it feels like. '],
  [/\b(?:nervous|anxious|stressed|scared|worried)\b/, 'Deep breath. It’s simple, and you know every piece in it. '],
  [/\bhid(?:e|ing) (?:my |the )?(?:belly|stomach|tummy|hips|thighs|arms|bump)\b/, 'Things that skim instead of cling, with one part that shows your shape. '],
  [/\bzoom\b|\bvideo call/, 'Only the top half shows, so that’s where it counts. '],
  [/\bmeet(?:ing)?\b.*\b(?:parents|family|mom|dad|in.?laws)\b/, 'Neat but not stiff, so they remember you and not the clothes. '],
  [/\b(?:on|for) (?:a|the|my) (?:plane|flight)\b|\bflying\b/, 'Soft pieces you can sit in, and a layer for when the cabin gets cold. '],
  [/\b(?:opera|ballet|symphony|philharmonic)\b/, 'No one checks at the door anymore, but dressing up is half the fun. '],
  [/\bgood first impression at a relaxed place\b/, 'One notch above what they wear there every day, and nothing stiff. '],
  [/(?<!mini ?)\bgolf(?:ing)?\b/, 'Most courses want a collar, no jeans and soft shoes, so check the club’s rules first. '],
  [/\bnew year'?s?\b.*\b(?:party|eve)\b/, 'The one night nobody is overdressed. '],
  [/\bfirst day\b(?!.*\b(?:school|class|college|uni))/, 'A little smarter than you think you need: it’s easy to dress down tomorrow. '],
  [/\bbowling\b/, 'You’ll swap your shoes there, so wear good socks. '],
  [/\bwine (?:tasting|bar|tour)\b|\bwinery\b|\bvineyard\b/, 'Relaxed but put together, and maybe not white near the reds. '],
  [/\bjury duty\b|\b(?:in|to|at|for) (?:the |traffic |small claims )?court\b(?!side)/, 'Quiet and respectful, with a layer because courtrooms run cold. '],
  [/\bdentist\b|\bdoctor'?s?\b(?! (?:who|bag|costume))|\bcheck.?up\b/, 'Easy to move in and easy to take off. '],
  [/\bto (?:go )?vote\b|\bvoting\b/, 'Lines can be long, so comfortable first. '],
  [/\bkaraoke\b/, 'You’ll be up there with the lights on you, so something you can move in. '],
  [/\bthanksgiving\b|\bbig dinner\b|\ball you can eat\b/, 'Something with room for seconds. '],
  [/\bhockey\b|\bice (?:rink|skating)\b/, 'It’s cold by the ice, so keep a layer on. '],
];

const money0 = (n: number) => money(n, displayCurrency());

/** Small questions about the conversation itself. */
function chat(q: string, history: AssistantTurn[], ctx: AssistantContext, base: AssistantTurn): AssistantTurn | undefined {
  const last = [...history].reverse().find((t) => t.outfits?.length)?.outfits?.[0].itemIds.map(ctx.lookup).filter((i): i is Item => !!i);
  if (/^(what|how) (can|do|else can) you (do|help|work)|^(?:hi|hey|hello)?[, ]*i'?m new(?: here)?\b|^(can you |please )*help( me)?[\s!?.]*$|^what are you|^who are you/.test(q))
    return { ...base, content: 'I dress you from your own closet: for today, a date, a job interview or the snow. Ask what goes with a piece, what to buy next or how to get a stain out. You can also just tell me things: “I bought a navy blazer”, “my jeans are in the wash”, “save it”, “plan it for Friday”.', followUps: ['What should I wear today?', 'Plan my week'] };
  if (last?.length && /^(but )?why\b|\bwhy (this|that|these|those|did you)/.test(q)) {
    const { reasons } = scoreOutfit(last, currentSeason());
    const good = reasons.filter((r) => !BAD.test(r)).slice(0, 3).map((r) => plainly(r));
    const rested = last.filter((i) => !i.worn && i.category !== 'accessory').length;
    return { ...base, content: `${list(good.map((g, n) => (n ? lower(g) : g))) || 'It’s the best match for what you asked'}.${rested > 1 ? ` It also uses ${rested} pieces you haven’t worn yet.` : ''}`, followUps: ['Something else', 'Something dressier'] };
  }
  if (/^(?:so |ok |hey )*(?:(?:is|does|do|are|will) (?:my|this|the|these|those|it) ?(?:outfit|look|fit|pieces|clothes)? ?(?:look |looks )?(?:good|ok|okay|nice|cute|bad|weird|work|match|go together|go)(?: together| on me)?|how do i look|(?:rate|judge) (?:my|this) (?:outfit|look|fit))[\s?.!]*$/.test(q)) {
    if (!last?.length) return { ...base, content: 'Tell me what’s in it, like “the grey sweater with black trousers and boots”, and I’ll say.', followUps: ['What should I wear today?'] };
    const { reasons } = scoreOutfit(last, currentSeason());
    const bad = reasons.filter((r) => BAD.test(r)).map((r) => plainly(r));
    const good = reasons.filter((r) => !BAD.test(r)).slice(0, 2).map((r) => plainly(r));
    return { ...base, content: bad.length ? `Almost. ${bad[0]}, so I’d change that first.` : `Yes, I’d wear it. ${list(good.map((g, n) => (n ? lower(g) : g)))}.`, followUps: ['Something dressier', 'Something else'] };
  }
  const slot = /^(and |ok |so )*(what |which )?(about )?(the |for )?([a-z]+)(?: then| with (?:it|that|this))?\s*\?*$/.exec(q)?.[5];
  const kind = slot && last?.length ? WORDS.find(([re]) => re.test(slot)) : undefined;
  if (kind && last) {
    const it = last.find(kind[2]);
    if (it) return { ...base, content: `The ${it.name.toLowerCase()}. ${many(it.name) ? 'They go' : 'It goes'} best with the rest.`, followUps: [`Different ${kind[1]}`, 'Something else'] };
  }
  if (/\b(delete|remove|get rid of|throw (out|away))\b/.test(q) && meant(q, ctx.wardrobe))
    return { ...base, content: 'Open it in your closet, tap the three dots and choose Remove. You can undo it right after.', actions: [{ type: 'go', label: 'Open my closet', to: 'closet' }] };
  if (/\b(in|need|doing) (the |my |to do )?(laundry|wash)\b|\bwhat'?s (clean|dirty)\b|\bwhat is (clean|dirty)\b/.test(q) && /^(what|which|is|anything|show)/.test(q)) {
    const away = ctx.wardrobe.filter((i) => i.away);
    return { ...base, content: away.length ? `In the laundry: your ${list(away.slice(0, 6).map((i) => i.name.toLowerCase()))}. Everything else is ready to wear.` : 'Nothing’s in the laundry, so all of it is ready to wear. To put something there, open it and tap the three dots.', actions: [{ type: 'go', label: 'Open my closet', to: 'closet' }], followUps: ['What should I wear today?'] };
  }
  if (/^(?:what|which) colou?rs? (?:do|did|have) i (?:wear|own|worn|have|buy)\b/.test(q) && ctx.wardrobe.length) {
    const worn = ctx.wardrobe.some((i) => i.worn);
    const tally = new Map<string, number>();
    for (const i of ctx.wardrobe) tally.set(colorName(i.color), (tally.get(colorName(i.color)) ?? 0) + (worn && /wear|worn/.test(q) ? (i.worn ?? 0) : 1));
    const top = [...tally].filter(([, n]) => n).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([c]) => c);
    return { ...base, content: `${list(top.map((c, n) => (n ? c.toLowerCase() : c)))}${worn && /wear|worn/.test(q) ? ', going by what you’ve logged' : ', going by what you own'}.`, followUps: ['What colors go together?', 'What should I wear today?'] };
  }
  if (/\bwear (the )?most\b|\bmost worn\b|\bfavou?rite (piece|thing|item)|\bbest (thing|piece|item) (in|i own|i have)/.test(q) && ctx.wardrobe.length) {
    const most = [...ctx.wardrobe].filter((i) => i.worn).sort((a, b) => (b.worn ?? 0) - (a.worn ?? 0)).slice(0, 3);
    if (/\bbest\b/.test(q) || !most.length) {
      const top = ctx.wardrobe.filter((i) => !i.away && i.category !== 'accessory').map((i) => ({ i, n: matchStats(i, ctx.wardrobe.filter((x) => x.id !== i.id)).outfits })).sort((a, b) => b.n - a.n)[0];
      if (top?.n) return { ...base, content: `${/\bbest\b/.test(q) ? '' : 'You haven’t logged enough to say yet, but your hardest worker is ready. '}Your ${top.i.name.toLowerCase()} ${many(top.i.name) ? 'make' : 'makes'} ${countOutfits(top.n, 'good outfit')}, more than anything else you own.`, followUps: [`What goes with my ${top.i.name.toLowerCase()}?`] };
    } else return { ...base, content: `Your ${list(most.map((i) => `${i.name.toLowerCase()} (${i.worn === 1 ? 'once' : `${i.worn} times`})`))}.`, followUps: ['What am I not wearing?', `What goes with my ${most[0].name.toLowerCase()}?`] };
  }
  if (/\b(how many|number of) (different )?(outfits|looks|combinations)\b/.test(q)) {
    const n = generateOutfits(ctx.wardrobe.filter((i) => !i.away), { limit: Infinity, diverse: false }).filter((o) => o.score >= GOOD && o.items.some((i) => i.category === 'shoes')).length;
    return { ...base, content: n ? `${countOutfits(n, 'good outfit')} from ${ctx.wardrobe.length} pieces.` : `Not one yet. Add ${stillNeeds(ctx.wardrobe) || 'a few more pieces'} and it starts to add up.`, followUps: ['What should I wear today?', 'Plan my week'] };
  }
  if (/\b(what'?s|what is|whats|describe|rate|judge|analy[sz]e|how'?s|how is) my (style|aesthetic|vibe)\b/.test(q) && ctx.wardrobe.length > 2) {
    const me = localStyleProfile(ctx.wardrobe, ctx.wishlist, ctx.saved, [], ctx.lookup);
    const top = me.palette.slice(0, 3).map((p) => p.name.toLowerCase());
    return { ...base, content: `${me.styleName}. Your closet is mostly ${list(top)}.`, actions: [{ type: 'go', label: 'See your style', to: 'style' }], followUps: ['What should I wear today?', 'What am I not wearing?'] };
  }
  if (/\broast\b/.test(q) && ctx.wardrobe.length > 5) {
    // Gently, and only about what's really in there.
    const count = new Map<string, Item[]>();
    for (const i of ctx.wardrobe) count.set(`${colorName(i.color).toLowerCase()} ${SHAPES[i.shape].label.toLowerCase()}`, [...(count.get(`${colorName(i.color).toLowerCase()} ${SHAPES[i.shape].label.toLowerCase()}`) ?? []), i]);
    const twins = [...count].filter(([, l]) => l.length > 1).sort((a, b) => b[1].length - a[1].length)[0];
    const plain = ctx.wardrobe.filter((i) => isNeutral(i.color)).length / ctx.wardrobe.length;
    const never = ctx.wardrobe.filter((i) => !i.worn && i.category !== 'accessory');
    const jabs = [
      twins && `${NUMBER[Math.min(twins[1].length, 10)].replace(/^./, (l) => l.toUpperCase())} pieces that are the same ${twins[0]}, in case the first one gets lonely.`,
      plain > 0.7 && `${plain > 0.95 ? 'Every single piece is' : `${NUMBER[Math.round(plain * 10)].replace(/^./, (l) => l.toUpperCase())} in ten pieces are`} neutral. A very well dressed filing cabinet.`,
      plain < 0.35 && 'So much color that getting dressed counts as a weather event.',
      never.length > 2 && ctx.wardrobe.some((i) => i.worn) && `The ${never[0].name.toLowerCase()} would like to know what it did wrong.`,
      ctx.wardrobe.some((i) => i.shape === 'sneakers') && ctx.wardrobe.every((i) => i.category !== 'shoes' || i.shape === 'sneakers') && 'Sneakers for everything, including, I assume, weddings.',
    ].filter((x): x is string => !!x);
    return { ...base, content: `${jabs.slice(0, 2).join(' ') || 'I looked for something mean to say and your closet is annoyingly sensible.'} Still, I’d wear most of it.`, followUps: ['Rate my closet', 'What should I wear today?'] };
  }
  const priced = ctx.wardrobe.filter((i) => i.price);
  if (/\b(most expensive|priciest|cheapest)\b.*\b(i (own|have|got)|my (closet|clothes|wardrobe|pieces?))\b|\b(what'?s|which is|what is) my (most expensive|priciest|cheapest)\b|\b(how much|what)('?s| is| are) my (closet|clothes|wardrobe) worth\b/.test(q)) {
    if (!priced.length) return { ...base, content: 'None of your pieces has a price yet. Open one, tap the three dots, then “Edit details” to add what you paid.' };
    const by = [...priced].sort((a, b) => priceValue(b)! - priceValue(a)!);
    if (/worth/.test(q)) return { ...base, content: `About ${total(by)} for the ${by.length === 1 ? 'one piece' : `${by.length} pieces`} with a price. The ${by[0].name.toLowerCase()} is the biggest part.` };
    const it = /cheapest/.test(q) ? by[by.length - 1] : by[0];
    return { ...base, content: `Your ${it.name.toLowerCase()}, at ${price(it)}.${it.worn ? ` You’ve worn it ${it.worn === 1 ? 'once' : `${it.worn} times`}, so ${price({ ...it, price: it.price! / it.worn })} a wear so far.` : ''}`, followUps: [`What goes with my ${it.name.toLowerCase()}?`] };
  }
  if (/\b(stylist|you|honest(ly)?)\b.*\b(say|think)\b.*\bmy (closet|wardrobe|clothes)\b|\b(review|rate|judge|critique|roast|assess) my (whole |entire )?(closet|wardrobe|clothes)\b|\bis my (closet|wardrobe) (good|ok|okay|bad|boring|basic|too \w+|enough)\b/.test(q) && ctx.wardrobe.length > 2) {
    const me = localStyleProfile(ctx.wardrobe, ctx.wishlist, ctx.saved, [], ctx.lookup);
    const good = generateOutfits(ctx.wardrobe.filter((i) => !i.away), { limit: Infinity, diverse: false }).filter((o) => o.score >= GOOD && o.items.some((i) => i.category === 'shoes')).length;
    const gaps = gapsIn(ctx.wardrobe).slice(0, 2).map((g) => g.say);
    return { ...base, content: `${me.styleName}, mostly ${list(me.palette.slice(0, 3).map((p) => p.name.toLowerCase()))}, and it already makes ${countOutfits(good, 'good outfit')}. ${gaps.length ? `What it still needs: ${list(gaps)}.` : 'Nothing big is missing, so wear it before you add to it.'}`, followUps: [gaps.length ? 'What am I missing?' : 'What am I not wearing?', 'What should I wear today?'] };
  }
  const help = appHelp(q);
  if (help) return { ...base, content: help.say, actions: help.to && [{ type: 'go', label: help.to === 'shop' ? 'Open Shop' : 'Open my closet', to: help.to }], followUps: ['What should I wear today?'] };
  // "What's planned this week?": the days that have something, as they hang in Week.
  if (/\b(?:what(?:'?s| is| do i have| have i got| did i)?|show(?: me)?|see) (?:my |the )?(?:plan(?:s|ned)?|outfits? (?:planned|i planned))\b(?!.*\b(?:mon|tues|wednes|thurs|fri|satur|sun)day|.*\bto(?:day|night|morrow)\b)|\bwhat does my week look like\b/.test(q) && !/^plan\b/.test(q)) {
    const days = Array.from({ length: 14 }, (_, n) => dayKey(new Date(Date.now() + n * 86400000))).filter((d) => ctx.plans[d]?.length);
    const named = (d: string) => (d === dayKey() ? 'Today' : new Date(`${d}T12:00`).toLocaleDateString('en-US', { weekday: 'long' }));
    if (!days.length) return { ...base, content: 'Nothing is planned yet. Say “plan my week” and every day gets its own outfit.', followUps: ['Plan my week', 'What should I wear today?'] };
    return { ...base, content: days.length === 1 ? `One day so far: ${named(days[0]).replace(/^T/, 't')}.` : `${cap(NUMBER[days.length] ?? String(days.length))} days are set: ${list(days.map((d) => named(d).replace(/^T(?=oday)/, 't')))}.`, outfits: days.slice(0, 5).map((d) => ({ title: named(d), itemIds: ctx.plans[d]! })), actions: [{ type: 'go', label: 'Open my week', to: 'planner' }] };
  }
  // "Move Friday's outfit to Saturday."
  const move = /\b(?:move|copy|switch|change|put|wear) (?:my |the )?(\w+?day|today|tonight|tomorrow)(?:'?s)? (?:outfit|look|plan|clothes)?(?: ?instead)? ?(?:to|on|for) (\w+?day|tomorrow|today)\b/.exec(q);
  if (move) {
    const at = (w: string) => (/today|tonight/.test(w) ? dayKey() : weekdayIn(w));
    const [from, to] = [at(move[1]), at(move[2])];
    const nice = (w: string) => (/^to/.test(w) ? w : cap(w));
    if (from && to && from !== to) {
      const set = ctx.plans[from];
      if (!set?.length) return { ...base, content: `Nothing is planned for ${nice(move[1])} yet.`, followUps: [`What should I wear ${/^to/.test(move[2]) ? move[2] : `on ${cap(move[2])}`}?`, 'Plan my week'] };
      return { ...base, content: `Tap below and it’s set for ${nice(move[2])} too. To empty ${nice(move[1])}, open that day in Week and tap the three dots.`, outfits: [{ title: cap(move[2]), itemIds: set }], actions: [{ type: 'plan', label: `Plan it for ${nice(move[2])}`, day: to, itemIds: set }] };
    }
  }
  // "What did I plan for Friday?", "What am I wearing tomorrow?": the calendar knows.
  if (/\b(what|which outfit|remind me what)\b.*\b(did i plan|i planned|have i planned|is planned|am i wearing|i'?m wearing|do i have planned)\b|\bmy plans? for\b/.test(q)) {
    const on = weekdayIn(q) ?? (/\b(today|tonight)\b/.test(q) ? dayKey() : undefined);
    const name = on === dayKey() ? 'today' : on && new Date(`${on}T12:00`).toLocaleDateString('en-US', { weekday: 'long' });
    const set = on ? ctx.plans[on] : undefined;
    if (on && set?.length) return { ...base, content: `This is planned for ${name}.`, outfits: [{ title: name!.replace(/^t/, 'T'), itemIds: set }], followUps: ['Something else', 'Plan my week'] };
    if (on && !/am i wearing|i'?m wearing/.test(q)) return { ...base, content: `Nothing is planned for ${name} yet.`, followUps: [`What should I wear ${on === dayKey() ? 'today' : `on ${name}`}?`, 'Plan my week'] };
  }
  // "I wore my black tee and jeans today": offer to log exactly that.
  const had = /^(?:so |today |hey )*i(?:'m| am)? (?:wore|wearing|have on|had on) (.+?)(?: (?:today|right now|now))?[\s.!]*$/.exec(q)?.[1];
  if (had && !/\b(yesterday|last|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|should|what|how)\b|\?/.test(q)) {
    const on: Item[] = [];
    for (const bit of had.split(/,|\band\b|\bwith\b|\+/)) {
      const m = meant(bit, ctx.wardrobe);
      const it = m && ctx.wardrobe.find((i) => m.hit(i) && !on.includes(i));
      if (it) on.push(it);
    }
    if (on.length) return { ...base, content: `Tap below and I’ll remember you wore your ${list(on.map((i) => i.name.toLowerCase()))} today.`, actions: [{ type: 'wear', label: 'Log it for today', itemIds: on.map((i) => i.id) }], followUps: [`What goes with my ${on[0].name.toLowerCase()}?`] };
  }
  if (/^(?:(?:thanks?|thank you|ok|okay),? )?(?:bye+|goodbye|good ?night|see (?:you|ya)(?: later| soon)?)[\s!.]*$/.test(q)) return { ...base, content: 'See you. Your outfit will be on the rail when you’re back.' };
  if (/^(?:please |can you )*(?:clear|delete|remove|cancel|reset|empty|undo) (?:my |the |all my |all )?(?:week|plans?|calendar|planner|planned outfits?)[\s.!]*$/.test(q))
    return { ...base, content: Object.keys(ctx.plans).length ? 'You can do that in Week: open a day, tap the three dots, then “Remove the plan”.' : 'Your week is already empty.', actions: [{ type: 'go', label: 'Open my week', to: 'planner' }] };
  const shown = history[history.length - 1]?.outfits ?? [];
  // "Is the trench warm enough for 20 degrees?": a light jacket on its own isn't, whatever goes under it.
  const cold = /\b(?:is|are|will|would) (?:my |the |a |this )?([a-z ]*?)(?: be| keep me)? warm (?:enough )?(?:for|in|at) (.+)$/.exec(q);
  if (cold) {
    const about = sceneIn(cold[2]);
    const piece = meant(cold[1], ctx.wardrobe);
    const it = piece && ctx.wardrobe.find((i) => piece.hit(i));
    const freezing = about.frozen || about.snow || /\bfreezing|\bwinter\b|\bsnow/.test(cold[2]);
    if (it?.category === 'outerwear' && (freezing || about.season === 'winter')) {
      const thin = THIN.test(it.name);
      return { ...base, content: thin ? `Not by itself. The ${it.name.toLowerCase()} stops wind, not cold. A thick sweater under it and a scarf get you through a short walk. Below freezing, wear something padded or wool.` : `Yes, with a sweater under it. ${freezing ? 'Add a scarf, gloves and a hat: that’s where the cold gets in.' : 'A scarf closes the gap at the neck.'}`, followUps: ['What should I wear today?'] };
    }
  }

  // "Umbrella?", "warm enough for shorts?": the forecast answers, or the month does.
  const bring = /^(?:so |and |hey )*(?:(?:do|should|will|would) i (?:need|bring|take|wear|pack|want) |is it |bring )?(?:cold enough for |too cold for |(?:warm|hot) enough (?:for|to wear) )?(?:an? |my |some )?(umbrella|gloves|scarf|hat|beanie|shorts|sunscreen|sunglasses)(?: (?:today|tonight|tomorrow|outside|weather))*[\s?.!]*$/.exec(q)?.[1];
  if (bring && (bring === 'umbrella' || /\b(?:need|bring|take|enough|too cold|should|do i)\b/.test(q)) && !shown.length) {
    const ahead = /tomorrow/.test(q);
    const w = ctx.forecast?.[ahead ? weekdayIn(q)! : dayKey()];
    const mine = ctx.wardrobe.find((i) => !i.away && meant(bring, ctx.wardrobe)?.hit(i));
    const which = mine ? `Your ${mine.name.toLowerCase()} would do.` : '';
    const about = w ? `It’${ahead ? 'll be' : 's'} ${inWords(w)}, down to ${temp(w.low)}.` : '';
    const month = new Date().toLocaleDateString('en-US', { month: 'long' });
    const cold = currentSeason() === 'winter';
    const say = (yes: boolean, blind: string) => `${w ? `${yes !== /too cold/.test(q) ? 'Yes' : 'No'}. ${about}` : blind} ${(w ? !yes : bring === 'shorts') ? '' : which}`.trim();
    const wet = !!w && (w.rainChance >= 50 || /Rain|Drizzle|Thunder/.test(w.label));
    const text =
      bring === 'umbrella' ? say(wet, 'I don’t have your forecast. If the sky looks grey, a small one in the bag costs you nothing.')
      : bring === 'shorts' ? say(!!w && w.high >= 20, cold ? `Not in ${month}, unless you’re somewhere warm. From about ${temp(20)} they’re comfortable.` : `From about ${temp(20)} they’re comfortable. Below that, light trousers.`)
      : bring === 'sunscreen' || bring === 'sunglasses' ? say(!!w && !wet && w.label !== 'Cloudy', 'If you’ll be outside for more than half an hour, yes. Even in winter.')
      : say(!!w && w.low <= 5, cold ? `In ${month}, most likely. Below ${temp(4)} you’ll be glad of it.` : `Only below about ${temp(4)}.`);
    return { ...base, content: text, followUps: ['What should I wear today?'] };
  }
  // "Do I need boots?" when a pair is already hanging there.
  const needs = /^(?:so |and |but )*(?:do i|should i|will i) (?:even |really )?(?:need|wear|bring|take) (?:a |my |any )?(boots|gloves|scarf|hat|beanie|umbrella|belt|socks)(?: (?:today|tonight|tomorrow|for (?:this|it|that)|there))?$/.exec(q)?.[1];
  if (needs) {
    const wet = [...history].slice(-6).some((t) => t.role === 'user' && /\bsnow|\brain|\bfreezing|\bcold|\bic[ey]/i.test(t.content));
    const kind = meant(needs, ctx.wardrobe);
    const mine = kind ? ctx.wardrobe.filter((i) => !i.away && kind.hit(i) && i.shape !== 'heels') : [];
    if (mine.length && needs !== 'belt') return { ...base, content: `${wet || currentSeason() === 'winter' ? 'Yes, and you have some: ' : 'Not a must, but you have some: '}the ${mine[0].name.toLowerCase()}.`.replace('some: the', many(mine[0].name) ? 'some: the' : 'one: the'), pieces: mine.slice(0, 3).map((i) => i.id), followUps: ['Something warmer', 'What should I wear today?'] };
  }
  // "Do I need a jacket?" is about the day, not about buying one.
  if (/^(?:so |and |but )*(?:do i|does (?:this|it|that)|should i|will i|would i|is it) (?:even |really )?(?:need|wear|bring|take|cold enough for) (?:a |my )?(?:jacket|coat|layer)(?: (?:with (?:this|it|that)|today|tonight|tomorrow|for (?:this|it)|on top|outside|over (?:this|it)))*[\s?.!]*$/.test(q)) {
    const now = currentSeason();
    const on = shown[0]?.itemIds.map(ctx.lookup).filter((i): i is Item => !!i) ?? [];
    const has = on.find((i) => i.category === 'outerwear');
    const when = new Date().toLocaleDateString('en-US', { month: 'long' });
    if (has && now !== 'summer') return { ...base, content: `It has one: the ${has.name.toLowerCase()}. In ${when} I’d keep it on.`, followUps: ['Without the coat', 'Something warmer'] };
    const out = /tomorrow/.test(q) ? undefined : ctx.forecast?.[dayKey()];
    if (out && !dressFor(out).needsLayer) return { ...base, content: `Not today: it’s ${inWords(out)}, and no colder than ${temp(out.low)}.`, followUps: ['What should I wear today?'] };
    if (now === 'summer') return { ...base, content: 'Probably not. Bring a light layer if you’ll be out late or somewhere with strong air conditioning.', followUps: ['What should I wear today?'] };
    const mine = ctx.wardrobe.filter((i) => !i.away && i.category === 'outerwear' && (!i.seasons.length || i.seasons.includes(now)));
    const layer = mine.sort((a, b) => warmth([b]) - warmth([a]))[now === 'winter' ? 0 : mine.length - 1];
    const set = layer && on.length ? [layer, ...on] : undefined;
    return { ...base, content: `In ${when}, yes${layer ? `. The ${layer.name.toLowerCase()}${on.length ? ', like this' : ' would do it'}` : ', and you don’t have a warm one hanging here yet'}. If it’s mild where you are, carry it.`, outfits: set ? [{ title: 'With a layer', itemIds: set.map((i) => i.id) }] : [], followUps: ['What should I wear today?'] };
  }
  if (shown.length && /^(?:so |ok |yes |yeah )*i(?:'m| am| did| just|'ve| have)? ?(?:wore|wear|wearing|worn) (?:it|this|that|this one|that one|the first(?: one)?)(?: today| already| now)?[\s.!]*$/.test(q))
    return { ...base, content: 'Nice. Tap below and I’ll remember it for today.', actions: [{ type: 'wear', label: 'Log it for today', itemIds: shown[0].itemIds }], followUps: ['What should I wear tomorrow?'] };
  if (shown.length > 1 && /^(?:and |so |ok )*(?:which (?:one |of (?:these|those|them) )?(?:is|would be|looks?|do you (?:like|prefer))(?: the)? ?(?:better|best|more|nicer|nicest|your favou?rite)?|what'?s your favou?rite|pick (?:one|for me)|you (?:pick|choose|decide))[\s?.!]*$/.test(q)) {
    const items = shown[0].itemIds.map(ctx.lookup).filter((i): i is Item => !!i);
    const look = { ...scoreOutfit(items), key: outfitKey(items), items };
    return { ...base, content: `The first one. ${describe(look, true)}`, outfits: [{ title: 'My pick', itemIds: shown[0].itemIds }], actions: [{ type: 'wear', label: 'Wearing it today', itemIds: shown[0].itemIds }], followUps: ['Something else'] };
  }
  if (/^(?:a )?(?:shorter|less text|keep it short|be brief|too long|tl;?dr)(?: answers?| replies| please)*[\s.!]*$/.test(q)) return { ...base, content: 'Sure. The outfits say most of it anyway.' };
  if (/\bcan you (?:see|look at|access) (?:my|what'?s in my) (?:clothes|closet|wardrobe|outfits?)\b/.test(q)) return { ...base, content: ctx.wardrobe.length ? `Yes, ${ctx.wardrobe.length === 1 ? 'the one piece' : `all ${ctx.wardrobe.length} pieces`} in your closet. Not what you have on right now, though, so tell me that.` : 'Only what you add here, and your closet is still empty. Tap + to add your first piece.', followUps: ['What should I wear today?'] };
  if (/^(please |can you )?(log|track|record) (my|this|today'?s|the) (outfit|look|clothes)/.test(q) && !last?.length)
    return { ...base, content: 'Tell me what you have on, like “I wore my black tee and jeans today”. Or tap Wear this under any outfit.', followUps: ['What should I wear today?'] };
  if (/^(?:ok |so )*(?:i (?:wore|'?m wearing|am wearing|have on) (?:this|that|it)(?: one)?(?: today| tonight| yesterday)?|mark (?:this|that|it) as worn)[\s.!]*$/.test(q) && !last?.length)
    return { ...base, content: 'Which one? Tell me the pieces, like “I wore my black tee and jeans today”, or tap Wear this under an outfit.', followUps: ['What should I wear today?'] };
  if (/^(please |can you )?(save|keep) (this|that|the) (outfit|look|one)/.test(q) && !last?.length)
    return { ...base, content: 'There’s no outfit here yet. Ask for one, then tap its heart and it hangs in Saved.', followUps: ['What should I wear today?'] };
  if (/^i (don'?t|do not|hate|dislike) ?(really )?(like|love)? ?(it|this|that|these|them|those)( one)?[\s.!]*$/.test(q) && !last?.length)
    return { ...base, content: 'Fair. Tell me what you’d like instead, like “more relaxed”, “something green” or “no boots”.', followUps: ['Something relaxed', 'Something dressier'] };
  // "Is this worth 80 dollars?" about nothing in particular: the sum that decides it.
  const cost = /\b(worth it|worth|too expensive|too much|good (deal|price))\b/.test(q) && !history[history.length - 1]?.picks?.length ? Number(/(\d{2,5})/.exec(q)?.[1]) || undefined : undefined;
  if (cost) return { ...base, content: `Think in wears. Worn once a week for a year, ${money0(cost)} comes to about ${money0(Math.max(1, Math.round(cost / 52)))} each time; worn three times, it’s ${money0(Math.round(cost / 3))}. If you can name three things you own that it goes with, it’s probably worth it.`, followUps: ['What am I missing?', 'What should I buy next?'] };
  if (/^(what'?s|what is|show me what'?s) in my (closet|wardrobe)\b|\bhow (big|full) is my (closet|wardrobe)\b|\b(summary|overview) of my (closet|wardrobe)\b/.test(q) && ctx.wardrobe.length) {
    const KINDS: [Item['category'], string][] = [['top', 'top'], ['bottom', 'bottom'], ['dress', 'dress'], ['outerwear', 'jacket or coat'], ['shoes', 'pair of shoes'], ['accessory', 'extra']];
    const MANY: Record<string, string> = { dress: 'dresses', 'jacket or coat': 'jackets and coats', 'pair of shoes': 'pairs of shoes' };
    const parts = KINDS.map(([c, one]) => ({ one, n: ctx.wardrobe.filter((i) => i.category === c).length })).filter((x) => x.n).map(({ one, n }) => `${NUMBER[n] ?? n} ${n === 1 ? one : MANY[one] ?? `${one}s`}`);
    return { ...base, content: `${ctx.wardrobe.length === 1 ? 'One piece' : `${(NUMBER[ctx.wardrobe.length] ?? String(ctx.wardrobe.length)).replace(/^[a-z]/, (l) => l.toUpperCase())} pieces`}: ${list(parts)}.`, actions: [{ type: 'go', label: 'Open my closet', to: 'closet' }], followUps: ['What’s my style?', 'What am I missing?'] };
  }
  const much = /\btoo (?:much|many) ([a-z ]+)/.exec(q)?.[1];
  const tone = much ? colorsIn(much)[0] : undefined;
  const toned = tone ? meant(tone, ctx.wardrobe) : undefined;
  if (tone && toned && ctx.wardrobe.length) {
    const n = ctx.wardrobe.filter(toned.hit).length;
    const most = n / ctx.wardrobe.length;
    return { ...base, content: most > 0.5 ? `${n} of your ${ctx.wardrobe.length} pieces are ${tone}. That makes everything match, but one color or a lighter layer would wake it up.` : `Not at all: ${n} of your ${ctx.wardrobe.length} pieces ${n === 1 ? 'is' : 'are'} ${tone}.`, followUps: [`What can I wear with ${tone}?`, 'What am I missing?'] };
  }
  if (/\bcostumes?\b|\bhalloween\b/.test(q)) return { ...base, content: 'Start from one color you already own and add a single obvious prop: all black with ears, denim and a bandana, a slip dress with a crown.', followUps: ['An all black outfit', 'A denim outfit'] };
  const wore = diary(q, ctx, base);
  if (wore) return wore;
  if (/^(please )?(add|save|put) (?!(it|this|that|some|more|another|a (hat|coat|jacket|layer|bag|scarf|belt)\b(?! to my)))(a |an |my |the )?[a-z' -]+( to my (closet|wardrobe))?[\s!.]*$/.test(q) && WORDS.some(([re]) => re.test(q)) && !/\b(outfit|look|with)\b/.test(q))
    return { ...base, content: 'Tap + to add it. A photo is best, or type its name and I’ll draw it for you.', actions: [{ type: 'go', label: 'Open my closet', to: 'closet' }] };
  if (/\b(dark|light|night) (mode|theme)\b/.test(q)) return { ...base, content: 'That’s in Settings, the gear at the top right. Pick Dark, Light or Automatic.' };
  if (/\b(are you|is this|you) (an? )?(real|ai|robot|bot|human|person|chat ?gpt|claude)\b/.test(q))
    return { ...base, content: 'I’m Hanger, the stylist in this app. Not a person, but I know every piece in your closet.', followUps: ['What should I wear today?', 'What’s my style?'] };
  if (/\bjoke\b|make me laugh/.test(q)) return { ...base, content: 'Why did the jeans break up with the belt? It was always holding them back. Now, what are we wearing?', followUps: ['What should I wear today?'] };
  if (/\b(love you|you'?re (the best|great|amazing|awesome|good)|good job|well done)\b/.test(q)) return { ...base, content: 'You make it easy. Good clothes.' };
  if (/\b(how do i look(?! (?:less|not|awake|healthy|cool|taller|slimmer|thinner|expensive|rich|classy|put|more|older|younger|better))|do i look (good|ok|okay|nice))\b/.test(q)) return { ...base, content: 'I can’t see you, but tell me what you have on, like “rate jeans and a grey sweater”, and I’ll tell you what I think.' };
  if (/^(?:so |hey )*(?:how|why) (?:do|did|does|are) (?:you|this|it|hanger|the app) (?:pick|choose|decide|picking|choosing|make|work)\b/.test(q) && !last?.length)
    return { ...base, content: 'I try every mix of what you own and score it: colors that go together, the same level of dressy, warm enough for the day. Then I leave out what you wore lately, and learn from what you save and skip.', followUps: ['What should I wear today?', 'Surprise me'] };
  if (/\b(?:does|is) (?:this|the|hanger)(?: app)? (?:cost|free|paid)\b|\bhow much (?:is|does) (?:(?:this|the) app|hanger)(?: cost)?$|\b(?:is|are) (?:this|it|the|hanger|you)(?: app)? (?:really |actually )?free\b|\bhow much (?:is|does) (?:(?:this|the) app|hanger)(?: cost)?[ ?]*$|\bdo i have to pay\b|\bsubscription\b/.test(q))
    return { ...base, content: 'Free, and no account. When something in Shop catches your eye, you buy it from the store itself.', followUps: ['What should I wear today?'] };
  if (/\bdo you (?:sell|ship|deliver)\b|\bcan i buy (?:clothes |stuff |things )?(?:here|from you)\b/.test(q))
    return { ...base, content: 'I don’t sell anything myself. Shop shows pieces that would go with your closet, and each one opens in the store that sells it.', actions: [{ type: 'go', label: 'See all in Shop', to: 'shop' }] };
  if (/\bwho (?:made|built|created|runs|owns) (?:you|this|the app|hanger)\b/.test(q))
    return { ...base, content: 'I’m Hanger, and I only work with clothes. Settings has the contact details of the people behind me.', followUps: ['What should I wear today?'] };
  if (/\bwheel ?chair\b/.test(q))
    return { ...base, content: 'Clothes cut for sitting: a higher back waist, a bit more length in the leg, stretch, and nothing bulky or with back pockets under you. Short jackets sit better than long coats, and slim sleeves stay clear of the wheels.', followUps: ['Something comfortable', 'What should I wear today?'] };
  if (/\bmy (?:boyfriend|girlfriend|husband|wife|mom|mum|dad|mother|father|friends?|sister|brother|partner|boss|parents)\b.*\b(?:hates?|doesn'?t like|don'?t like|didn'?t like|made fun of|laughed at|makes? fun)\b/.test(q))
    return { ...base, content: 'You’re the one wearing it. If it fits and you feel like yourself in it, keep it. If they had a point, tell me which piece and I’ll swap it.', followUps: ['Something different', 'What should I wear today?'] };
  if (/\b(?:my )?(?:favou?rite|fav) colou?r\b/.test(q) && !colorsIn(q).length)
    return { ...base, content: 'Which one is it? Say it like “something with green” and I’ll build around it.', followUps: ['Something with blue', 'Something with green'] };
  // Never a grown-up's closet for a child.
  if (/\bmy (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|little|older|younger|oldest|youngest|teenage)[ -]?(?:years?|yrs?|yo|y\/o|months?|mo)?[ -]?(?:old)?(?: (?:son|daughter|kid|boy|girl|child|baby|niece|nephew|one))?\b(?=.*\bwear\b)|\bmy (?:niece|nephew|grandson|granddaughter|grandkids?|child|children|teenager|teen|students?|class)\b.*\bwear\b|\b(?:wear|outfits?|clothes)\b.*\bfor (?:my |a )(?:\d+[ -]?(?:years?|yrs?|months?)[ -]old|niece|nephew|toddler|newborn|child|teenager)\b/.test(q) && !/\bmy (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten) (?!(?:years?|yrs?|months?)\b)/.test(q))
    return { ...base, content: 'I only know your closet, not theirs. For kids, layers they can take off themselves, shoes they can run in, and one thing they picked on their own. Tell me where you’re all going and I’ll dress you to match.', followUps: ['What should I wear today?'] };
  if (/^(?:so |hey |hi )*(?:what'?s|what is|do you have) (?:your|a) name\b/.test(q)) return { ...base, content: 'Hanger. I look after your closet.', followUps: ['What should I wear today?'] };
  if (/^how old are you\b/.test(q)) return { ...base, content: 'Younger than your oldest sweater, probably. What are we wearing?', followUps: ['What should I wear today?'] };
  if (/^can you (?:see|hear|watch) me\b/.test(q)) return { ...base, content: 'No. I only see the photos you add or send me, nothing else.' };
  if (/^(?:my|our) (?:son|daughter|kid|girlfriend|boyfriend|wife|husband|mom|mum|dad|brother|sister|friend|partner|roommate|cousin|niece|nephew) (?:needs?|wants?|is looking for|has to (?:find|buy|wear))\b(?! me\b)/.test(q) || /\bwhat (?:should|can|do) (?:my |the )(?:son|daughter|kids?|baby|toddler|girlfriend|boyfriend|wife|husband|mom|mum|dad|brother|sister|friend|partner|roommate|date) wear\b/.test(q))
    return { ...base, content: 'I only know your closet, not theirs. Tell me what you’re wearing it to and I’ll dress you to match.', followUps: ['What should I wear today?'] };
  if (/\b(outfit|clothes|something|wear|dress|style)\b.*\bfor my (son|daughter|kids?|baby|toddler|girlfriend|boyfriend|wife|husband|mom|mum|dad|brother|sister|friend|partner|roommate)\b(?! ?'?s)(?!.*\b(wedding|party|birthday|graduation|dinner)\b)/.test(q))
    return { ...base, content: 'I only know your closet, not theirs. Tell me what you’re wearing it to and I’ll dress you to match.', followUps: ['What should I wear today?'] };
  if (/^(you'?re|youre|you are|u r|ur) (so |really )?(dumb|stupid|bad|useless|wrong|trash|ass)|^(that|this)('s| is|s)? (is )?(bad|ugly|trash|awful|terrible)/.test(q))
    return { ...base, content: 'Fair. Tell me what’s off, like “no boots” or “more relaxed”, and I’ll do better.', followUps: last?.length ? ['Something else'] : ['What should I wear today?'] };
  const shownNow = [...history].reverse().find((t) => t.outfits?.length)?.outfits;
  const choice = last?.length ? /^(?:actually |ok |okay |cool |nice |great |perfect |just |please |yes |yeah |and |can you |let'?s )*(?:(keep|save|pick|choose|go with|i'?ll take|i'?ll wear|i like|i love|take|wear|plan|schedule|put|set|ok|yes|yeah|okay) (?:it|this|that)|(?:(keep|save|pick|choose|go with|i'?ll take|i'?ll wear|i like|i love|take|wear|plan|schedule|put|set|ok|yes|yeah|okay) )?(?:number |option )?(?:the )?(first|1st|top|second|2nd|third|3rd|last|middle|one|two|three|[123])(?= ?(?:one\b|outfit|look|option|for\b|on\b|[\s!.]*$)))(?: ?(?:one|outfit|look|option))?(?: (?:for |on )?(?:next )?(today|tomorrow|tonight|(?:sun|mon|tues|wednes|thurs|fri|satur)day))?[\s!.]*$/.exec(q) : null;
  // "The black one": the outfit with something black in it, dresses and coats first.
  const shade = !choice && shownNow?.length ? /^(?:ok |okay |yes |i like |i love |maybe |i'?ll take |go with )*the ([a-z]+) (?:one|outfit|look|dress)[\s!.]*$/.exec(q)?.[1] : undefined;
  const hue = shade ? colorsIn(shade)[0] : undefined;
  const about = [...history].reverse().find((t) => t.role === 'user')?.content ?? '';
  const inHue = hue && !/\bwith (?:my|this|the|that)\b/i.test(about) ? meant(`${hue} one`, ctx.wardrobe)?.hit ?? ((i: Item) => i.name.toLowerCase().includes(hue)) : undefined;
  if (inHue) {
    const rank = (o: { itemIds: string[] }) => Math.max(0, ...o.itemIds.map((id) => ctx.lookup(id)).map((i) => (i && inHue(i) ? { dress: 4, top: 3, outerwear: 2, bottom: 2 }[i.category as string] ?? 1 : 0)));
    const best = [...shownNow!].sort((a, b) => rank(b) - rank(a))[0];
    if (rank(best) > 0) return { ...base, content: 'Good choice.', outfits: [{ title: 'Your pick', itemIds: best.itemIds }], actions: [{ type: 'wear', label: 'Wearing it today', itemIds: best.itemIds }, { type: 'save', label: 'Save it', itemIds: best.itemIds }] };
  }
  const verb = choice?.[1] ?? choice?.[2];
  const nth = choice?.[3] ? ({ first: 0, '1st': 0, top: 0, one: 0, '1': 0, second: 1, '2nd': 1, middle: 1, two: 1, '2': 1, third: 2, '3rd': 2, three: 2, '3': 2 }[choice[3]] ?? 99) : 0;
  const chosen = choice && shownNow ? shownNow[Math.min(nth, shownNow.length - 1)].itemIds : undefined;
  const onDay = choice?.[4] && !/^to(?:day|night)$/.test(choice[4]) ? choice[4] : undefined;
  if (choice && chosen && (/^(?:plan|schedule|put|set)$/.test(verb ?? '') || onDay)) {
    // The day they said, the one they were talking about, or tomorrow.
    const day = (onDay && weekdayIn(onDay)) || (choice[4] && !onDay ? dayKey() : undefined) || ([...history].reverse().filter((t) => t.role === 'user').map((t) => weekdayIn(t.content.toLowerCase())).find(Boolean) ?? weekdayIn('tomorrow')!);
    const name = day === dayKey() ? 'today' : new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' });
    return { ...base, content: `Tap below and it’s set for ${name}.`, outfits: [{ title: `For ${name}`, itemIds: chosen }], actions: [{ type: 'plan', label: `Plan it for ${name}`, day, itemIds: chosen }] };
  }
  if (chosen) {
    const kept = ctx.saved.some((o) => [...o.itemIds].sort().join() === [...chosen].sort().join());
    const save = { type: 'save' as const, label: 'Save it', itemIds: chosen };
    const wear = { type: 'wear' as const, label: 'Wearing it today', itemIds: chosen };
    return { ...base, content: kept ? 'Good choice. It’s already in Saved.' : 'Good choice.', outfits: [{ title: 'Your pick', itemIds: chosen }], actions: kept ? [wear] : /^(?:keep|save)$/.test(verb ?? '') ? [save, wear] : [wear, save] };
  }
  if (/\b(what'?s|how'?s|what is|how is) the (weather|temperature)|will it (rain|snow)/.test(q) && !/\bwhat (?:should|do|can) i (?:wear|put on)\b/.test(q)) {
    const then = weekdayIn(q);
    const now = ctx.forecast?.[then ?? dayKey()];
    return now
      ? { ...base, content: `${inWords(now)} ${then ? (/tomorrow/.test(q) ? 'tomorrow' : `on ${new Date(`${then}T12:00`).toLocaleDateString('en-US', { weekday: 'long' })}`) : 'today'}, down to ${temp(now.low)}. ${dressFor(now).tip}.`, followUps: ['What should I wear today?'] }
      : { ...base, content: `Tell me how it is, like “50 degrees and rainy”, and I’ll dress you for it.${weatherAvailable ? ' Or tell me your city, like “I live in Boston”, and I’ll check every day.' : ''}` };
  }
  if (/\btrend(s|y|ing)?\b|\bin style\b|\bin fashion\b/.test(q))
    return { ...base, content: 'I can’t follow trends without the AI connection. What never dates: clothes that fit, two or three colors, and one piece you love.', followUps: ['What should I wear today?'] };
  return undefined;
}

/** "What did I wear yesterday?", "When did I last wear my boots?" Answered from what they logged. */
function diary(q: string, ctx: AssistantContext, base: AssistantTurn): AssistantTurn | undefined {
  const when = /\bwhen (did|was the last time) i (last )?w(ear|ore)\b|\blast time i wore\b/.test(q);
  if (!when && !/\bwhat (did|have) i (wear|wore|worn|had on|have on)\b|\bwhat i wore\b/.test(q)) return undefined;
  const log = [...(ctx.wearLog ?? [])].filter((e) => e.itemIds.length && e.day <= dayKey()).sort((a, b) => b.day.localeCompare(a.day));
  const none = (content: string): AssistantTurn => ({ ...base, content: `${content} Tap Wear this when you put an outfit on and I’ll remember it.`, followUps: ['What should I wear today?'] });
  const said = (day: string) => {
    const ago = Math.round((new Date(`${dayKey()}T12:00`).getTime() - new Date(`${day}T12:00`).getTime()) / 86400000);
    return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : ago < 7 ? new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' }) : new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  };
  if (when) {
    const kind = meant(q, ctx.wardrobe);
    const mine = kind ? ctx.wardrobe.filter(kind.hit) : [];
    if (!mine.length) return undefined;
    const hit = log.find((e) => mine.some((i) => e.itemIds.includes(i.id)));
    const it = hit ? mine.find((i) => hit.itemIds.includes(i.id))! : mine[0];
    const one = it.name.toLowerCase();
    if (!hit) return none(`You haven’t logged your ${one} yet.`);
    return { ...base, content: `${said(hit.day)}, with this.`, outfits: [{ title: said(hit.day), itemIds: hit.itemIds }], followUps: [`What goes with my ${one}?`] };
  }
  const back = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return dayKey(d);
  };
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const named = names.findIndex((n) => q.includes(n));
  const day = /\byesterday\b/.test(q) ? back(1) : /\btoday\b/.test(q) ? back(0) : named >= 0 ? back((new Date().getDay() - named + 7) % 7 || 7) : undefined;
  if (day) {
    const hit = log.find((e) => e.day === day);
    if (!hit) return none(`Nothing logged for ${lower(said(day)).replace(/^[a-z]+day$/, (d) => (d === 'today' || d === 'yesterday' ? d : d.charAt(0).toUpperCase() + d.slice(1)))}.`);
    return { ...base, content: `${said(day)} you wore this.`, outfits: [{ title: said(day), itemIds: hit.itemIds }], followUps: ['Something else'] };
  }
  if (!log.length) return none('Nothing logged yet.');
  const some = log.slice(0, 3);
  return { ...base, content: some.length > 1 ? `The last ${NUMBER[some.length]} days you logged.` : 'The last one you logged.', outfits: some.map((e) => ({ title: said(e.day), itemIds: e.itemIds })), followUps: ['What should I wear today?'] };
}

const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** "Do I have any boots?", "How many shirts do I own?", "What do I own that's black?" */
function closetAnswer(q: string, ctx: AssistantContext, base: AssistantTurn): AssistantTurn | undefined {
  const asks = /\bhow many\b|\b(do|did) i (even )?(have|own|already have|already own)\b|\bhave i got\b|^do i need more \w+[?.!]*$|^(show|list) (me )?(all )?(of )?my\b/.test(q);
  // How many you need is advice, not a count.
  if (/\bhow many\b.*\b(?:need|enough|too many|should i (?:have|own))\b/.test(q)) return undefined;
  if (!asks || /\bto wear\b|\bnot wear|\bnever\b|\bgo(es)? with\b|\boutfit/.test(q)) return undefined;
  const go: AssistantAction[] = [{ type: 'go', label: 'Open my closet', to: 'closet' }];
  // Olive shorts aren't swim trunks, and leather boots aren't for the rain.
  const use = purposeOf({ name: q });
  if (use) {
    const those = ctx.wardrobe.filter((i) => purposeOf(i) === use);
    const what = { wet: 'made for rain', sun: 'like that', party: 'like that', swim: 'to swim in', ski: 'made for snow', gym: 'made for the gym', bride: 'like that', xmas: 'like that', bed: 'to sleep in' }[use];
    if (!those.length) return { ...base, content: `You don’t own anything ${what} yet.`, actions: ctx.canSearch ? [{ type: 'search', label: 'Search stores', query: { wet: 'rain boots', sun: 'straw hat', party: 'sequin top', swim: 'swimwear', ski: 'ski wear', gym: 'gym clothes', bride: 'wedding dress', xmas: 'Christmas sweater', bed: 'pajamas' }[use] }] : go };
    return { ...base, content: `Yes, your ${list(those.slice(0, 4).map((i) => i.name.toLowerCase()))}.`, picks: those.slice(0, 4).map((i) => ({ itemId: i.id, reason: 'Yours' })), actions: go };
  }
  const kind = meant(q, ctx.wardrobe);
  const plenty = kind && /^(?:so |and )*(?:do i|have i) (?:have |own |got |need )?(too many|enough|more)\b/.exec(q)?.[1];
  if (plenty) {
    const mine = ctx.wardrobe.filter(kind.hit);
    const n = mine.length;
    // Roughly what covers a normal week of one kind of thing.
    const most = mine.every((i) => i.category === 'top') ? 10 : mine.every((i) => i.category === 'bottom') ? 6 : mine.every((i) => i.category === 'shoes') ? 6 : 4;
    const idle = mine.filter((i) => !i.lastWorn).length;
    const pair = mine.every((i) => i.category === 'shoes') ? (n === 1 ? ' pair' : ' pairs') : '';
    const some = `${n === 1 ? 'one' : (NUMBER[n] ?? String(n))}${pair}`;
    const say = !n ? `You don’t own any, so one good ${/shoes|boots|sneakers|loafers|heels|jeans|trousers/.test(q) ? 'pair' : 'one'} would be a start.` : n > most ? `You own ${some}, which is plenty.${idle > 1 ? ` ${idle === n ? 'You haven’t worn any of them yet' : `You haven’t worn ${NUMBER[idle] ?? idle} of them yet`}, so start there.` : ''}` : n <= 2 ? `You own ${some}. That works, and one more in a different color or style would give you more outfits.` : `You own ${some}, which covers most weeks. Add one only for something these can’t do.`;
    return { ...base, content: say, picks: mine.slice(0, 6).map((i) => ({ itemId: i.id, reason: 'Yours' })), actions: go };
  }
  if (!kind) {
    if (/\b(ties?|watch(es)?|necklaces?|jewell?ery|earrings?|rings?|sunglasses|gloves|socks|suits?|swim\w*|bikini|underwear|pajamas)\b/.test(q)) return { ...base, content: 'I don’t see one in your closet.', actions: go };
    if (!/how many (clothes|pieces|items|things|clothing)/.test(q)) return undefined;
    return { ...base, content: `${ctx.wardrobe.length} pieces.`, actions: go };
  }
  // "A leather jacket" isn't the denim one.
  const cloth = /\b(leather|suede|denim|linen|wool|silk|satin|corduroy|velvet|cashmere|canvas|puffer|trench|bomber|chelsea|cargo|flannel|floral|striped|running)\b/.exec(q)?.[1];
  const kin = /\bdenim(?! [a-z])/.test(q) ? ctx.wardrobe.filter((i) => i.shape === 'jeans' || /denim/i.test(i.name)) : ctx.wardrobe.filter(kind.hit);
  const mine = cloth ? kin.filter((i) => i.name.toLowerCase().includes(cloth) || (cloth === 'denim' && /denim|indigo/i.test(colorName(i.color)))) : kin;
  if (!mine.length && kin.length) return { ...base, content: `${/^(?:puffer|trench|bomber|chelsea|cargo|floral|striped|running)$/.test(cloth!) ? 'Nothing like that' : `Nothing in ${cloth}`}. The closest you own ${kin.length === 1 ? 'is' : 'are'} your ${list(kin.slice(0, 3).map((i) => i.name.toLowerCase()))}.`, picks: kin.slice(0, 3).map((i) => ({ itemId: i.id, reason: 'In your closet' })) };
  if (!mine.length) {
    const more = ctx.shopNudges !== false ? ctx.shop.filter(kind.hit).slice(0, 2) : [];
    // No white shirt, but there is a blue one.
    const word = kind.word.split(' ').pop()!;
    const near = kind.word.includes(' ') ? ctx.wardrobe.filter(meant(word, [])?.hit ?? (() => false)).slice(0, 3) : [];
    if (near.length) return { ...base, content: `Not in that color. The closest you own ${near.length === 1 ? 'is' : 'are'} your ${list(near.map((i) => i.name.toLowerCase()))}.`, picks: near.map((i) => ({ itemId: i.id, reason: 'In your closet' })) };
    return { ...base, content: `Nothing like that in your closet.${more.length ? ' Shop has these.' : ''}`, picks: more.map((i) => ({ itemId: i.id, reason: 'From Shop' })), ...(more.length ? {} : { actions: go }) };
  }
  const n = NUMBER[mine.length] ?? String(mine.length);
  return {
    ...base,
    content: `${mine.length > 1 ? `${n.charAt(0).toUpperCase()}${n.slice(1)}${mine.length > 9 ? ', and here are nine of them' : ''}` : `Just one, your ${mine[0].name.toLowerCase()}`}. Tap ${mine.length > 1 ? 'any' : many(mine[0].name) ? 'them' : 'it'} to see what goes with ${mine.length < 2 && many(mine[0].name) ? 'them' : 'it'}.`,
    pieces: mine.slice(0, 9).map((i) => i.id),
    actions: go,
    followUps: [`What goes with my ${mine[0].name.toLowerCase()}?`],
  };
}

/** "Jeans or chinos for dinner?", "Is my hoodie okay for a restaurant?", "Can I wear sneakers with trousers?" */
function choose(question: string, pool: Item[], base: AssistantTurn, seed: number): AssistantTurn | undefined {
  const q = question.toLowerCase().replace(/’/g, "'");
  const occasion = occasionIn(q);
  const scene = sceneIn(question);
  const best = (i: Item, also?: Item, not?: Item) => looksFor(not ? pool.filter((x) => x.id !== not.id) : pool, occasion, seed, NO_WISH, also && also.category !== i.category ? [i, also] : [i], [], scene).looks[0];
  const ids = (o: ScoredOutfit) => o.items.map((i) => i.id);
  const the = (i: Item) => `the ${i.name.toLowerCase()}`;
  // A flowered dress or a pink shirt is just what guests wear.
  const guest = !MOURNING.test(q) && !/\b(?:black tie|gala|red carpet|interview)\b/.test(q);
  const suits = (i: Item) => !occasion || i.styles.includes(occasion) || (occasion === 'formal' && i.styles.includes('smart') && (dressy(i) >= 2 || (guest && (i.category === 'dress' || i.shape === 'shirt'))));

  const rankOf = (i: Item) => dressy(i) - (RELAXED.has(i.shape) ? 0.8 : 0);

  const either = /^(?:should i wear |do i wear |which is better,? |what's better,? )?(?:my |the |a )?([a-z' -]+?) or (?:my |the |a )?([a-z' -]+?)(?: (?:for|to|with|on|in)\b.*|\?*$)/.exec(q);
  if (either) {
    const [a, b] = [either[1], either[2]].map((w) => {
      const m = meant(w, pool);
      return m && pool.find(m.hit);
    });
    if (!a !== !b && WORDS.some(([re]) => re.test(either[1])) && WORDS.some(([re]) => re.test(either[2]))) {
      const it = (a ?? b)!;
      const look = best(it);
      if (look) return { ...base, content: `${the(it).replace(/^t/, 'T')}, since you don’t own ${meant(a ? either[2] : either[1], [])!.word.replace(/^(?!.*s$)/, 'a ')}. ${describe(look, true)}`, outfits: [{ title: `With ${the(it)}`, itemIds: ids(look) }], actions: [{ type: 'wear', label: 'Wearing this today', itemIds: ids(look) }] };
    }
    if (a && b && a.id !== b.id) {
      const tail = / with (?:my |the |a )?([a-z' -]+)/.exec(q)?.[1];
      const also = tail ? meant(tail, pool) : undefined;
      const looks = [a, b].map((i) => ({ i, look: best(i, also && pool.find(also.hit), i === a ? b : a) }));
      if (looks[0].look && looks[1].look) {
        const rank = (x: (typeof looks)[number]) => x.look.score + (suits(x.i) ? 0.5 : 0) + (occasion === 'smart' || occasion === 'formal' ? 0.2 * rankOf(x.i) : 0);
        const [win, lose] = rank(looks[0]) >= rank(looks[1]) ? looks : [looks[1], looks[0]];
        const why = suits(win.i) && !suits(lose.i) ? 'They suit it better.' : rankOf(win.i) > rankOf(lose.i) && occasion ? 'They’re the smarter of the two.' : 'Both work, though.';
        const plural = many(win.i.name);
        return {
          ...base,
          content: `${the(win.i).replace(/^t/, 'T')}. ${plural ? why : why.replace('They suit', 'It suits').replace('They’re', 'It’s')} ${describe(win.look, true)}`,
          outfits: [win, lose].map((x) => ({ title: `With ${the(x.i)}`, itemIds: ids(x.look) })),
          actions: [{ type: 'wear', label: 'Wearing the first today', itemIds: ids(win.look) }],
        };
      }
    }
  }

  // "Can I wear shorts in October?"
  const timed = /\b(?:can|should|could) i (?:still )?wear (?:a |an |my |the )?([a-z' -]+?) (?:in|when it'?s|this) (?:the )?(?:[a-z]+)/.exec(q);
  const late = timed && scene.season ? WORDS.find(([re]) => re.test(timed[1])) : undefined;
  if (late && /^(shorts|sandals|coat|boots|scarf|beanie|gloves|sweater|knit)/.test(late[1])) {
    const bare = /^(shorts|sandals)/.test(late[1]);
    const s = scene.season!;
    const when = bare
      ? { summer: 'Yes, that’s what they’re for.', spring: 'Yes, once it’s over about 65°F (18°C).', fall: 'On a warm day, yes. Over about 65°F (18°C) you’ll be comfortable; below that, go long.', winter: 'Only indoors or somewhere warm. Outside, go long.' }[s]
      : { summer: 'Too warm for most days. Fine for a cold office or a late evening.', spring: 'On cooler days, yes. Pick the lighter ones.', fall: 'Yes, this is the time for it.', winter: 'Yes, every day if you like.' }[s];
    return { ...base, content: when, followUps: ['What should I wear today?', 'Something else'] };
  }

  // "Is 40 degrees too cold for shorts?"
  const tooMuch = /\btoo (cold|hot|warm)\b.*\bfor (?:a |an |my |the )?([a-z' -]+)/.exec(q);
  const about = tooMuch && scene.season ? meant(tooMuch[2], pool) : undefined;
  if (about) {
    const it = pool.find(about.hit);
    if (it) {
      const summery = it.shape === 'shorts' || it.shape === 'sandals' || it.shape === 'skirt';
      const wintry = it.shape === 'coat' || it.shape === 'knit' || it.shape === 'boots' || it.shape === 'beanie' || it.shape === 'scarf';
      const yes = tooMuch![1] === 'cold' ? summery && (scene.season === 'winter' || scene.season === 'fall') : wintry && scene.season === 'summer';
      const looks = looksFor(yes ? pool.filter((i) => i.shape !== it.shape) : pool, occasion, seed, NO_WISH, yes ? [] : [it], [], scene).looks;
      if (looks.length) return { ...base, content: `${yes ? 'Yes, leave those for another day.' : 'No, you’ll be fine.'} ${describe(looks[0], true)}`, outfits: looks.map((o, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds: ids(o) })), actions: [{ type: 'wear', label: 'Wearing the first today', itemIds: ids(looks[0]) }] };
    }
  }

  // Only pieces, nothing else: "grey sweater with black trousers and boots", "does my sweater match my chinos".
  const bits = q
    .replace(/^(?:so |ok |and )*(?:(?:does|do|would|will|is|are) |i'?m wearing |wearing |i have on |today i'?m wearing )?/, '')
    .replace(/(?: (?:match|go together|work|look good|ok(?:ay)?|good))*(?: together)?[\s?.!]*$/, '')
    .split(/\s*(?:,|\+|\band\b|\bwith\b|\b(?:match(?:es)?|go(?:es)?|works?|pairs?)(?: with)?\b)\s*/)
    .filter(Boolean);
  const listed = bits.length > 1 && bits.every((b) => b.split(/\s+/).length <= 5 && WORDS.some(([re]) => re.test(b)) && !/\b(what|which|how|where|when|outfit|need|buy|no|without|not|or)\b/.test(b) && meant(b, pool));
  // "Rate my outfit: jeans and a grey sweater"
  if (listed || /\brate\b|\bhow (is|are|about|does)\b.*\b(outfit|look|together)\b|\bwhat do you think of\b|^(is|are|does|do) .*\b(work|look good|match) together\b|\bthoughts on\b/.test(q)) {
    const worn: Item[] = [];
    for (const bit of listed ? bits : q.replace(/^.*?(rate|think of|thoughts on|how (is|are|about|does))( my)?( outfit)?:?/, '').split(/,|\band\b|\bwith\b|\+/)) {
      const m = meant(bit, pool);
      const it = m && pool.find((i) => m.hit(i) && !worn.some((w) => w.category === i.category));
      if (it) worn.push(it);
    }
    if (worn.length > 1) {
      const { score, reasons } = scoreOutfit(worn, undefined, occasion);
      const off = reasons.find((r) => BAD.test(r));
      const whole = looksFor(pool, occasion, seed, NO_WISH, worn, [], scene).looks[0];
      const extra = whole?.items.filter((i) => !worn.includes(i)).map(the) ?? [];
      return {
        ...base,
        content: `${score >= 0.8 && !off ? 'Good outfit' : score >= 0.65 ? 'It works' : 'Not the strongest mix'}${off ? `${score >= 0.65 ? ', though' : ':'} ${/Little contrast/.test(off) ? 'the pieces are close in tone' : /Mixes dressy/.test(off) ? 'it mixes dressy and casual' : /compete/.test(off) ? 'the colors compete a bit' : /Christmas/.test(off) ? 'red with green looks like Christmas' : 'the pieces belong to different seasons'}` : ''}.${extra.length ? ` ${score >= 0.65 ? 'I’d finish it with' : 'If you love it anyway, add'} ${list(extra)}.` : ''}`,
        outfits: whole ? [{ title: 'Finished', itemIds: ids(whole) }] : [],
        actions: whole ? [{ type: 'wear', label: 'Wearing this today', itemIds: ids(whole) }] : [],
      };
    }
  }

  if (!/^(is|are|can|could|would|does|do|should|will)\b/.test(q)) return undefined;
  const withIt = /\b(?:wear |do )?(.+?) (?:with|and) (?:a |an |my |the )?(.+)/.exec(q);
  const pieces = withIt ? [withIt[1], withIt[2].split(' with ')[0]].map((w) => meant(w, pool)) : [];
  if (pieces[0] && pieces[1] && /\bwear\b|\bgo\b|\bwork\b|\bmatch/.test(q) && WORDS.some(([re]) => re.test(withIt![1])) && WORDS.some(([re]) => re.test(withIt![2]))) {
    const [a, b] = pieces.map((m) => pool.find(m!.hit));
    if (a && b && a.id !== b.id && a.category !== b.category) {
      // "My suit jacket and my suit trousers with sneakers": the third counts too.
      const last = /\bwith (?:my |the |a |an )?((?:[a-z]+ )?[a-z]+)[\s.!?]*$/.exec(q)?.[1];
      const m = last ? meant(last, pool) : undefined;
      const c = m && pool.find((i) => m.hit(i) && i.category !== a.category && i.category !== b.category);
      const o = looksFor(pool, occasion, seed, NO_WISH, c ? [a, b, c] : [a, b], [], scene).looks[0];
      if (o) {
        const fine = !scoreOutfit(c ? [a, b, c] : [a, b]).reasons.some((r) => BAD.test(r));
        return { ...base, content: `${fine ? 'Yes, they work together.' : 'You can, if the rest stays simple.'} ${describe(o, true)}`, outfits: [{ title: 'Together', itemIds: ids(o) }], actions: [{ type: 'wear', label: 'Wearing this today', itemIds: ids(o) }] };
      }
    }
  }
  const one = occasion && /\b(ok|okay|good|fine|alright|work|appropriate|wear|too|right|enough)\b/.test(q) ? meant(q, pool) : undefined;
  const it = one && pool.find(one.hit);
  if (!it && occasion === 'formal' && /\b(shorts|jeans|sneakers|trainers|hoodie|t-?shirt|tee|flip ?flops|leggings|sweatpants|joggers)\b/.test(q)) {
    const { looks } = looksFor(pool, occasion, seed, NO_WISH, [], [], scene);
    if (looks.length) return { ...base, content: `Better not, that’s too relaxed for it. ${describe(looks[0])}`, outfits: looks.map((o, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds: ids(o) })), actions: [{ type: 'wear', label: 'Wearing the first today', itemIds: ids(looks[0]) }] };
  }
  if (it && (shapeIn(q) || WORDS.some(([re]) => re.test(q))) && /\bmy\b|\bwear\b/.test(q)) {
    const yes = suits(it);
    const looks = yes ? looksFor(pool, occasion, seed, NO_WISH, [it], [], scene).looks : looksFor(pool.filter((i) => i.id !== it.id), occasion, seed, NO_WISH, [], [], scene).looks;
    if (looks.length)
      return {
        ...base,
        content: yes ? `Yes, ${the(it)} ${many(it.name) ? 'work' : 'works'} for that. ${describe(looks[0], true)}` : `${the(it).replace(/^t/, 'T')} ${many(it.name) ? 'are' : 'is'} a bit too relaxed for that. ${describe(looks[0], true)}`,
        outfits: looks.map((o, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds: ids(o) })),
        actions: [{ type: 'wear', label: 'Wearing the first today', itemIds: ids(looks[0]) }],
      };
  }
  return undefined;
}

/** "Why?", "something else" or "what would it go with" about the pieces just recommended. */
function aboutPicks(q: string, asked: string, ctx: AssistantContext, history: AssistantTurn[], base: AssistantTurn): AssistantTurn | undefined {
  const picks = history[history.length - 1]?.picks ?? [];
  const first = picks[0] && ctx.lookup(picks[0].itemId);
  if (!first) return /^(?:show me |any |ok )?(?:more|others?|something else|anything else)$/.test(q) ? { ...base, content: 'That’s everything like it in Shop right now.', actions: [{ type: 'go', label: 'See all in Shop', to: 'shop' }] } : undefined;
  const name = first.name.toLowerCase();
  if (PRICE.test(q)) {
    const cost = priceValue(first);
    return { ...base, content: cost != null ? `The ${name} ${many(first.name) ? 'are' : 'is'} about ${money0(cost)}. The store has the exact price.` : `The store has the price for the ${name}. Tap it, then “Find it in stores”.`, picks, followUps: ['Something cheaper', 'What would it go with?'] };
  }
  if (/^(but |ok )?why\b/.test(q)) {
    const s = matchStats(first, ctx.wardrobe);
    return { ...base, content: s.outfits ? `The ${name} ${many(first.name) ? 'go' : 'goes'} with ${s.partners} pieces you own and ${many(first.name) ? 'add' : 'adds'} ${countOutfits(s.outfits, 'new outfit')}.` : `The ${name} ${many(first.name) ? 'are' : 'is'} the closest to what you asked for, but harder to pair with what you own.`, picks: picks.slice(0, 1), followUps: ['What would it go with?', 'Something else'] };
  }
  if (/\b(what|how) (would|does|do|could|can|should) (it|that|they|i|this|those) .*\b(go with|wear|style|match|pair)\b|^(style|wear) (it|that|them)\b|\boutfits? with (it|that|them)\b/.test(q)) {
    const { looks } = looksFor([...ctx.wardrobe.filter((i) => !i.away), first], undefined, Date.now() % 997, NO_WISH, [first]);
    if (!looks.length) return { ...base, content: `Nothing you own goes with the ${name} yet.`, followUps: ['Something else'] };
    return { ...base, content: `With the ${name} added. ${describe(looks[0], true)}`, outfits: looks.map((o, n) => ({ title: n ? `Option ${n + 1}` : 'My pick', itemIds: o.items.map((i) => i.id) })), followUps: ['What should I wear today?'] };
  }
  if (/^(show me |ok |any )?(something|anything|what|others?|other ones|more|different( ones?)?|another( one)?|no|nah|next)( else| ones| options)?$/.test(q)) {
    const shown = new Set(history.flatMap((t) => t.picks?.map((p) => p.itemId) ?? []));
    const next = answerTo(asked, { ...ctx, shop: ctx.shop.filter((i) => !shown.has(i.id)) }, undefined, []);
    return next.picks?.length ? next : { ...base, content: 'That’s everything like it in Shop right now.', actions: [{ type: 'go', label: 'See all in Shop', to: 'shop' }] };
  }
  return undefined;
}

/** "I own a white tee and blue jeans": offer to hang them. Also used when the AI is on, since only the app can do it. */
export function hanging(question: string, ctx: AssistantContext, history: AssistantTurn[] = []): AssistantTurn | undefined {
  const change = told(question, ctx, history);
  if (change) return change;
  // "I only have one coat" is a worry, not a new coat, unless nothing hangs there yet.
  if (ctx.wardrobe.length && early(question)) return undefined;
  // "Add a belt" under an outfit is about the outfit.
  if (/^\W*(?:please |can you |could you )?(?:add|put|hang)\b/i.test(question) && !/\b(?:closet|wardrobe)\b/i.test(question) && history[history.length - 1]?.outfits?.length) return undefined;
  const vague = /^\W*(?:i |we )?(?:just |have |also )*(?:got|bought|ordered) (?:some |a few |a pair of |a )?(?:new )?(shoes|clothes|stuff|things|pants|outfits?|accessories)[\s.!]*$/i.exec(question)?.[1]?.toLowerCase();
  if (vague && !shapeIn(vague)) return { role: 'assistant', content: 'Nice. What did you get? Say it like “white sneakers and a navy coat” and I’ll hang it in your closet.', source: 'device', at: Date.now() };
  // Asked for a list, or nothing hangs there yet: "a white tee and blue jeans" is enough.
  const invited = !ctx.wardrobe.length || (ctx.wardrobe.length < 4 && /,| and /.test(question)) || /(?:[Tt]ell me what you own|You can just tell me|What did you get\?)/.test(history[history.length - 1]?.content ?? '');
  const said = saidToOwn(question, ctx.wardrobe) ?? (invited ? saidToOwn(`i own ${question}`, ctx.wardrobe) : undefined);
  if (!said) return undefined;
  if (said.have.length === 1 && !said.add.length && !said.other.length)
    return { role: 'assistant', content: `Your ${said.have[0]} ${many(said.have[0]) ? 'are' : 'is'} already in the closet. Got another? Say “I bought ${many(said.have[0]) ? '' : 'a '}new ${said.have[0].replace(/^new /, '')}”.`, source: 'device', at: Date.now(), followUps: [`What goes with my ${said.have[0]}?`] };
  if (!(said.add.length || said.other.length)) return undefined;
  const base: AssistantTurn = { role: 'assistant', content: '', source: 'device', at: Date.now() };
  const { add, have, other, guessed } = said;
  const no = other.length ? ` There’s no place for ${list(other.map((x) => (/s$/.test(x) ? x : `a ${x}`)))} yet.` : '';
  if (!add.length) return { ...base, content: no.trim() };
  const got = have.length ? ` You already have ${have.length > 1 ? 'the others' : `the ${have[0]}`}.` : '';
  const color = guessed.length ? ` I’ll guess ${guessed.length > 1 ? 'the colors you didn’t say' : `the color of the ${guessed[0]}`}. Tap a piece in Closet to change it.` : ` You can swap in ${add.length > 1 ? 'photos' : 'a photo'} any time.`;
  return {
    ...base,
    content: `${add.length > 1 ? `${(NUMBER[add.length] ?? String(add.length)).replace(/^[a-z]/, (l) => l.toUpperCase())} new pieces${add.length > 3 ? '' : `: ${list(add)}`}.` : `Got it: ${add[0]}.`}${got}${no}${color}`,
    actions: [{ type: 'own', label: add.length > 1 ? `Hang all ${add.length} in my closet` : 'Hang it in my closet', names: add }],
  };
}

const KIND_OF = /^(?:light|dark|bright|pale|wash|washed|skinny|slim|straight|wide|leg|baggy|loose|relaxed|flared?|bootcut|high|low|waist(?:ed)?|rise|cropped|oversized|boxy|fitted|long|short|sleeved?|maxi|midi|mini|linen|cotton|wool|cashmere|leather|suede|denim|silk|satin|velvet|corduroy|knit|knitted|fleece|canvas|cable|striped|plaid|checked|floral|chelsea|ankle|knee|ballet|running|winter|summer|cargo|puffer|trench|bomber|dress|polo|graphic|plain|button|down|up|v|neck|crew|zip|chunky|platform|new|old|vintage|and)$/;
const HUE_ONLY = { test: (w: string) => colorsIn(w)[0] === w.replace(/^(?:light|dark|sky|bright) /, '').replace('gray', 'grey') };

/** A message that is nothing but a piece or a color. */
function justNamed(question: string): { name: string; color?: boolean } | undefined {
  const name = question.toLowerCase().trim().replace(/[?!.,]+$/, '').replace(/^(?:with )?(?:(?:my|a|an|the|some) )?/, '').replace(/ (?:outfits?|looks?|ideas|outfit ideas)$/, '');
  if (HUE_ONLY.test(name)) return { name, color: true };
  const words = name.split(/[ -]+/);
  const last = words[words.length - 1];
  return words.length < 6 && shapeIn(last) && !/^(?:tie|dress|watch)$/.test(name) && words.slice(0, -1).every((w) => KIND_OF.test(w) || HUE_ONLY.test(w)) ? { name } : undefined;
}

export function localAnswer(question: string, ctx: AssistantContext, photo?: string, history: AssistantTurn[] = [], split = false): AssistantTurn {
  const care = careFor(question) ?? (ctx.wardrobe.length ? early(question) : undefined) ?? meaningOf(question);
  if (care) return { role: 'assistant', at: Date.now(), source: 'device', content: care };
  if (history.length) question = question.replace(/^(?:is|does) (?:this|it|that)(?: outfit| fit| look)? (?:look )?(?:fire|drip|clean|tuff|tough|hard|bussin|mid|cringe)[?.! ]*$/i, 'is this good').replace(/^(?:can|could) (?:u|you) rate (?:it|this|that)[?.! ]*$|^rate (?:it|this|that)[?.! ]*$/i, 'is this good').replace(/^make (?:it|this) (?:more |look )?(?:fire|drip|harder|cooler|cool|sick|dope|tuff)(?:ier)?[?.! ]*$/i, 'something bolder');
  question = question.replace(/^(?:bet|say less|w|dub|fire|sheesh|slay|ate|valid|tuff|facts|aight|ight)[?.! ]*$/i, 'perfect');
  // Nothing on screen yet to have an opinion about.
  if (!photo && !history[history.length - 1]?.outfits?.length && !history[history.length - 1]?.picks?.length && /^(?:is|does) (?:this|it|that)(?: outfit| fit| look)? (?:look )?(?:fire|drip|good|ok|cute|clean|tuff|tough|hard|bussin|mid|cringe)[?.! ]*$/.test(question.toLowerCase()))
    return { role: 'assistant', at: Date.now(), source: 'device', content: 'Show me: tap the camera and add a photo, or list it like “grey hoodie, blue jeans, white sneakers” and I’ll say what I think.' };
  const typed = question;
  // "My suit" is two pieces on the rail.
  question = question.replace(/^suit(?:ed)? up[?.! ]*$/i, 'wear my suit').replace(/^(?:something |an outfit |a look )?(?:for )?(?:a |the |my )?([a-z' ]+?) in my ((?:[a-z]+ )?suit)[?.! ]*$/i, 'wear my $2 to a $1');
  const jacket = ctx.wardrobe.find((i) => i.shape === 'blazer' && ctx.wardrobe.some((x) => x.shape === 'trousers' && x.color === i.color));
  const listed = suitsIn(ctx.wardrobe);
  const suits: [Item, Item][] = listed.length || !jacket ? listed : [[jacket, ctx.wardrobe.find((x) => x.shape === 'trousers' && x.color === jacket.color)!]];
  // A bathing suit or a tracksuit is something else altogether.
  const otherSuit = /\b(?:bathing|swim|track|jump|ski|snow|wet|sweat|body|boiler|space|birthday|gym|running|rain|lounge|play|diving|dry|hazmat|union|cat|flight|racing|sun)[- ]?suits?\b/i.test(question);
  const told = /\b([a-z]+) suit\b/i.exec(question)?.[1].toLowerCase().replace('gray', 'grey');
  // A color, a cloth or a word from its name says which suit. "Business suit" is any of them.
  const hue = told ? colorIn(told) : undefined;
  const whose = told && (hue || /^(?:linen|wool|velvet|corduroy|seersucker|tweed|cotton|silk|satin|checked|striped|pinstripe|pinstriped|plaid|light|dark)$/.test(told) || suits.some(([j]) => j.name.toLowerCase().split(/[^a-z]+/).includes(told) && !/^(?:my|the|a|an)$/.test(told))) ? told : undefined;
  // "My grey suit" is never the navy one: only the suit they named, or none.
  const named = otherSuit ? [] : whose ? suits.filter(([j]) => j.name.toLowerCase().replace('gray', 'grey').split(/[^a-z]+/).includes(whose) || (hue && colorName(j.color) === colorName(hue))) : suits;
  const suit = named[0];
  const suitName = ([j]: [Item, Item]) => j.name.toLowerCase().replace(/ jacket$/, '').replace(/ blazer$/, ' suit');
  const MY_SUIT = /(?:\b(?:my|the)|\bwear a) (?:[a-z]+ )?suit\b(?! (?:jacket|trousers|pants|case))/i;
  if (suit && /^(?:where(?:'s| is)|find|show(?: me)?|do i (?:have|own)) (?:my |a )?(?:[a-z]+ )?suit[?.! ]*$/i.test(question))
    return { role: 'assistant', at: Date.now(), source: 'device', content: `It hangs as two pieces in Closet: the ${suit[0].name.toLowerCase()} and the ${suit[1].name.toLowerCase()}.`, followUps: ['What goes with my suit?'] };
  const odd = otherSuit && /\b(?:my|the) ([a-z]+[- ]?suits?)\b/i.exec(question)?.[1].toLowerCase();
  if (odd && suits.length && !ctx.wardrobe.some((i) => i.name.toLowerCase().replace(/[- ]/g, '').includes(odd.replace(/[- ]/g, '').replace(/s$/, ''))))
    return { role: 'assistant', at: Date.now(), source: 'device', content: `There’s no ${odd} in your closet yet. If you own one, tell me and I’ll hang it.` };
  if (!split && MY_SUIT.test(question) && !otherSuit && !/\b(?:buy|need|get a|rent|worth|invest)\b/i.test(question)) {
    if (!suit && suits.length)
      return { role: 'assistant', at: Date.now(), source: 'device', content: `There’s no ${whose} suit in your closet. You have ${suits.length > 1 ? suits.map((s) => `the ${suitName(s)}`).join(' and ') : `the ${suitName(suits[0])}`}.`, followUps: [`What goes with my ${suitName(suits[0])}?`] };
    // Never guess whose one goes.
    if (named.length > 1 && /\b(?:delete|remove|get rid|got rid|sold|sell|gave|give|donat\w*|lost|threw|cleaners?|wash|laundry|lent|borrow\w*|back|ruined|ripped|too (?:big|small|tight|short|long))\b/i.test(question))
      return { role: 'assistant', at: Date.now(), source: 'device', content: `Which one: ${named.map((s) => `the ${suitName(s)}`).join(' or ')}?`, followUps: named.slice(0, 3).map((s) => question.replace(MY_SUIT, `my ${suitName(s)}`)) };
  }
  if (!suit && !otherSuit && ctx.shopNudges !== false && /^(?:find|get|show|shop for|buy|i (?:want|need|am looking for)|looking for)(?: me)?(?: to buy)? (?:a|an) (?:[a-z]+ )?suit(?: for [a-z ]+)?[?.! ]*$/i.test(question)) {
    const legs = ctx.shop.find((i) => i.shape === 'trousers' && i.styles.includes('formal'));
    const top = ctx.shop.find((i) => i.shape === 'blazer');
    if (top && legs)
      return { role: 'assistant', at: Date.now(), source: 'device', content: `No full suit in Shop right now. The ${top.name.toLowerCase()} with the ${legs.name.toLowerCase()} does the same job almost everywhere, and you can wear each on its own.`, picks: [top, legs].map((i) => ({ itemId: i.id, reason: 'Two halves that work as one' })) };
  }
  if (!suits.length && !otherSuit && !photo && /^(?:(?:can i|should i|i want to|let me|how do i) )?(?:wear|style) (?:my|a|the) (?:[a-z]+ )?suit(?: today| tonight| tomorrow)?[?.! ]*$/i.test(question) && ctx.wardrobe.length) {
    const near = localAnswer('what should i wear to a wedding', ctx);
    return { ...near, content: 'There’s no suit in your closet yet. If you own one, say “I have a navy suit” and I’ll hang it. Until then, this is the smartest you have.' };
  }
  if (suit && /\b(?:buy|need|get|find|find me|want) (?:a|another|a new) (?:[a-z]+ )?suit\b/i.test(question))
    return { role: 'assistant', at: Date.now(), source: 'device', content: `You already have the ${suitName(suit)}, and one good suit covers weddings, interviews and funerals. A second shirt or tie changes it more than a second suit would.`, followUps: ['What goes with my suit?'] };
  if (suit && !split && MY_SUIT.test(question) && !/\b(?:buy|need|get|rent|worth|invest)\b/i.test(question)) {
    // Someone may call both halves just "Navy suit".
    const plain = (n: string, half: string) => (/\bsuit$/.test(n) ? `${n} ${half}` : n);
    const halves = [plain(suit[0].name.toLowerCase(), 'jacket'), plain(suit[1].name.toLowerCase(), 'trousers')];
    // Dressed for something smart, unless they say where.
    const where = occasionIn(question.toLowerCase()) || /\bwith\b.*\b(?:sneakers|tee|t-?shirt|hoodie)\b/i.test(question) ? '' : ' somewhere formal';
    const a = localAnswer(`${question.replace(MY_SUIT, `${/\bwear a /i.test(question) ? 'wear ' : ''}my ${halves[0]} and my ${halves[1]}`).replace(/[?.! ]+$/, '')}${where}`, ctx, photo, history, true);
    const whole = /suit/.test(halves[0]) ? halves[0].replace(/ jacket$/, '') : halves[0].replace(/ blazer$/, ' suit');
    return { ...a, content: a.content.replace(`${halves[0]} and ${halves[1]}`, whole).replace(`${halves[1]} and ${halves[0]}`, whole).replace(/until they’re ready/, 'until it’s ready').replace(/they’re gone from/, 'it’s gone from').replace(/take them out so I stop picking them/, 'take it out so I stop picking it').replace(/\b(the|Your|your|The) (?:[a-z]+ )?suit (?:trousers|pants) work\b/, `$1 ${whole} works`) };
  }
  // "I want new shoes" is shopping; under an outfit, "I want a jacket" is about that outfit.
  const wanted = photo ? undefined : /^(?:i |we )(?:really |just )*(?:want|need|would like|wanna get)(?: to (?:buy|get))? (?:an? |some )?(new )?((?:(?!to |my |the |outfit|look|something|anything)[a-z'-]+ ?){1,3}?)[\s.!?]*$/i.exec(question.replace(/’/g, "'"));
  if (wanted && meant(wanted[2], []) && !/\b(?:outfits?|looks?|for|with|and|or|but|no|not)\b/i.test(wanted[2])) {
    const on = history[history.length - 1]?.outfits?.length;
    const have = ctx.wardrobe.some((i) => meant(wanted[2], [])!.hit(i));
    if (on && have && !wanted[1]) question = `with a ${wanted[2]}`;
    else if (ctx.shopNudges !== false) question = `find me ${wanted[2]}`;
  }
  if (!photo && history.length) {
    const before = firstShown(question, history);
    if (before) return { ...before, at: Date.now(), source: 'device', content: 'Here it is again.' };
    const plain = aboutLook(question, history, ctx.lookup);
    if (plain) return { role: 'assistant', at: Date.now(), source: 'device', content: plain };
    question = inThread(question, history, ctx.wardrobe, ctx.lookup);
  }
  // A full closet without a dress or heels isn't shopping for them, unless they're named or on the wishlist.
  const asked = [...history.filter((t) => t.role === 'user').slice(-4).map((t) => t.content), question].join(' ');
  if (ctx.wardrobe.length >= 8 && !ctx.wardrobe.some((i) => ONE_FAMILY.has(i.shape)) && !ctx.wishlist.some((i) => ONE_FAMILY.has(i.shape)) && !/\b(?:dress(?:es)?|gowns?|jumpsuits?|skirts?|blouses?|heels?|pumps|stilettos|flats|ballet|wom[ae]n'?s?|girls?|girly|femin\w+|ladies|gifts?|presents?)\b/i.test(asked))
    ctx = { ...ctx, shop: ctx.shop.filter((i) => !ONE_FAMILY.has(i.shape)) };
  // "Warmer" is still about Friday's dinner; "what should I wear today" isn't.
  const alone = /\b(?:today|tonight|right now)\b/i.test(question) || NEW_ASK.test(question.toLowerCase());
  const lately = [...(alone ? [] : history.filter((t) => t.role === 'user').slice(-2).map((t) => t.content)), question].join(' ').toLowerCase();
  // "Dinner on Friday" gets Friday's weather, as far as the forecast goes.
  const later = weekdayIn(lately);
  const day = later && !/\bnext\b/.test(lately) ? later : ELSEWHEN.test(lately) ? undefined : dayKey();
  const weather = day ? ctx.forecast?.[day] : undefined;
  sky = skyOf(weather);
  skyUsed = false;
  suggested = picksOf(history);
  // "How do I wash my jeans", then "can I dry them": advice goes on as advice, unless clothes came in between.
  const heard = history[history.length - 1];
  const next = photo || !heard || heard.outfits?.length || heard.picks?.length ? undefined : history.filter((t) => t.role === 'user').slice(-3).reverse().map((t) => nextFact(question, t.content)).find(Boolean);
  if (next) return { role: 'assistant', content: next === heard?.content ? 'Yes, just like that.' : next, source: 'device', at: Date.now() };
  let a = answerTo(question, ctx, photo, history);
  // Only names are known here, not labels: a plain "crewneck sweater" could be wool.
  if (a.outfits?.length && /\b(?:allerg\w* to|can'?t (?:wear|stand)|no|without) wool\b/i.test(typed)) {
    const knit = a.outfits.flatMap((o) => o.itemIds).map(ctx.lookup).find((i) => i && (i.shape === 'knit' || i.shape === 'cardigan') && !/cotton|acrylic|cashmere|linen/i.test(i.name));
    if (knit) a = { ...a, content: `${a.content} I only know the name of the ${knit.name.toLowerCase()}, so check its label for wool first.` };
  }
  // Several sentences, and together they make no sense: the last one it knows is the one that counts.
  if (LOST.test(a.content)) {
    const said = question.split(/(?<=[.?!\n])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
    for (const one of said.length > 1 ? said.reverse() : []) {
      const b = answerTo(one, ctx, photo, history);
      if (!LOST.test(b.content) && !NOD.test(b.content)) {
        a = b;
        break;
      }
    }
  }
  // A short follow-up that means nothing alone: answer it about what's on screen.
  if (!photo && (LOST.test(a.content) || /^Good to know/.test(a.content))) a = aboutThat(question, history, ctx) ?? a;
  // "Something relaxed" with nothing on screen to change: start one.
  if (!photo && LOST.test(a.content) && /^(?:show me |i want |give me |how about |maybe )?(?:something|anything|an outfit|a look) (?:more |a bit |a little )?[a-z]+(?: please)?[\s.!?]*$/i.test(question)) {
    const b = answerTo(/\b(?:else|new|different|other)\b/i.test(question) ? 'what should i wear today' : `what should i wear today, ${question.replace(/\b(?:relaxed|chill|comfier)\b/i, 'casual')}`, ctx);
    if (b.outfits?.length) a = b;
  }
  // "No boots" holds until they ask about something new or ask for boots again.
  const no = a.outfits?.length ? standing(question, history, ctx.wardrobe) : [];
  if (no.length && a.outfits!.some((o) => o.itemIds.some((id) => ctx.wardrobe.some((i) => i.id === id && no.some((x) => x.hit(i)))))) {
    const left = ctx.wardrobe.filter((i) => !no.some((x) => x.hit(i)));
    const mine = { ...ctx, wardrobe: left };
    const b = canDress(left.filter((i) => !i.away)) ? answerTo(question, mine, photo, history) : undefined;
    if (b?.outfits?.length) a = b;
  }
  // The same words again would look like it didn't hear: say there's nothing more.
  const was = [...history].reverse().find((t) => t.role === 'assistant');
  if (was && a.content === was.content && /^(?:and |ok |no |nah |show me |any |anything |something )*(?:more|others?|else|another(?: one)?|not (?:that|this|those)(?: one)?|no|different(?: ones?)?|cheaper)[\s.!?]*$/i.test(question) && JSON.stringify(a.picks) === JSON.stringify(was.picks) && !a.outfits?.length && !LOST.test(a.content))
    a = { ...a, content: a.picks?.length ? 'That’s everything like it in Shop right now. Tell me a color, a price or what it’s for, and I’ll look again.' : 'That’s all I have on this. Tell me where you’re going and I’ll dress you.', picks: undefined, pieces: undefined };
  // "Which tie with the navy blazer?" when there is no tie: say so before showing the blazer.
  const which = a.outfits?.length ? /^(?:which|what) ((?:[a-z]+ )?[a-z]+?) (?:goes |go |should i wear |do i wear |looks? (?:good|best) |to wear )?(?:with|for|under|over) /.exec(question.toLowerCase())?.[1] : undefined;
  const kind = which && shapeIn(which) ? meant(which, ctx.wardrobe) : undefined;
  if (kind && !ctx.wardrobe.some(kind.hit) && !/don’t own|don’t have|^You have /.test(a.content)) a = { ...a, content: `You don’t own ${aOr(kind.word)} yet. ${a.content}` };
  // "Cheaper" when they're already looking at the cheapest.
  if (a.picks?.length === 1 && /cheaper|expensive|pricey/i.test(typed) && /^Nothing like that under/.test(a.content) && was?.picks?.some((p) => p.itemId === a.picks![0].itemId)) {
    const it = ctx.shop.find((i) => i.id === a.picks![0].itemId);
    if (it) a = { ...a, content: `The ${it.name.toLowerCase()} ${many(it.name) ? 'are' : 'is'} already the cheapest in Shop.` };
  }
  // Small casual tips don't belong at a gala or a funeral.
  if (a.outfits?.length && (/\bblack tie\b|\bgala\b|\binterview\b|\bceremony\b/i.test(lately) || MOURNING.test(lately)))
    a = { ...a, content: a.content.replace(/Leave the top button open and it stays easy/, 'Tuck the shirt in and it looks twice as sharp').replace(/Roll the tee sleeves once if they feel long/, 'Make sure everything is clean and pressed: it counts more than the pieces').replace(/Roll the sleeves twice and leave the top button open|Push the sleeves up a little so it looks less stiff|Turn the jeans up once so the boots show|Tuck the front of the tee in and leave the coat open/, 'Every piece looks at home there') };
  // Nobody leaves their coat open in the snow.
  if (a.outfits?.length && (/\b(?:cold|freezing|snow\w*|rain\w*|windy|chilly|warmer|winter)\b/i.test(lately) || (skyUsed && weather && dressFor(weather).season === 'winter')))
    a = { ...a, content: a.content.replace(/Leave the coat open so the sweater shows/, 'A sweater under a coat is warm without looking bulky').replace(/Tuck the front of the tee in and leave the coat open/, 'Button the coat up and only the collar has to look good').replace(/Let a little ankle show[^,.]*/, 'Warm socks, since the sneakers are the thinnest part') };
  if (!skyUsed || !weather || !a.outfits?.length) return a;
  // Say it once in a talk, not on every answer.
  const says = day === dayKey() ? `It’s ${inWords(weather)} today. ` : `It’ll be ${inWords(weather)} ${/\btomorrow\b/.test(lately) ? 'tomorrow' : `on ${new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' })}`}. `;
  return a.content.startsWith('It’s ') || history.slice(-8).some((t) => t.content.startsWith(says)) ? a : { ...a, content: says + a.content };
}

function answerTo(question: string, ctx: AssistantContext, photo?: string, history: AssistantTurn[] = []): AssistantTurn {
  const town = weatherAvailable && !photo ? cityIn(question) : undefined;
  if (town) return { role: 'assistant', at: Date.now(), source: 'device', content: 'Then I can dress you for the real weather there. Only the city name gets looked up.', actions: [{ type: 'city', label: `Use ${town}`, city: town }] };
  question = tidy(question);
  alreadySaid(history.filter((t) => t.role === 'assistant').slice(-5).map((t) => t.content));
  // "It's clean now" is about whatever went into the wash a moment ago.
  if (/^(?:ok |oh |and )*(?:it'?s|its|they'?re|it is|they are) (?:all )?(?:clean|dry|back|ready|washed)(?: (?:now|again))?[.! ]*$/i.test(question.replace(/’/g, "'"))) {
    const wash = [...history].reverse().flatMap((t) => t.actions ?? []).find((a) => a.type === 'away' && a.away);
    const it = wash?.type === 'away' ? ctx.lookup(wash.itemIds[0]) : undefined;
    if (it) question = `my ${it.name.toLowerCase()} ${many(it.name) ? 'are' : 'is'} clean`;
  }
  const hang = photo ? undefined : hanging(question, ctx, history);
  if (hang) {
    // "The jeans are in the wash" under an outfit: a new outfit without them, too.
    const out = hang.actions?.find((a) => a.type === 'away' && a.away);
    if (out?.type !== 'away' || !history[history.length - 1]?.outfits?.length) return hang;
    const gone = new Set(out.itemIds);
    const asked = thread('something else', history, ctx.wardrobe)?.start ?? [...history].reverse().find((t) => t.role === 'user')?.content ?? 'what should i wear';
    const next = answerTo(asked, { ...ctx, wardrobe: ctx.wardrobe.filter((i) => !gone.has(i.id)) });
    return next.outfits?.length ? { ...next, content: hang.content, actions: [out], followUps: next.followUps } : hang;
  }
  // Something it didn't understand doesn't end the subject: "cheaper" is still about the jacket from before.
  history = history.filter((t, n) => !(t.role === 'assistant' ? LOST.test(t.content) : LOST.test(history[n + 1]?.content ?? '')));
  // Only the recent talk matters, and a long one would be slow to go over.
  history = writtenOut(history.slice(-24), ctx.lookup);
  question = onTrip(question, history);
  const edit = photo ? undefined : oneDay(question, history, ctx.wardrobe.filter((i) => !i.away), { role: 'assistant', content: '', source: 'device', at: Date.now() }, history.length);
  if (edit) return edit;
  const perDay = photo ? undefined : eachDay(question, ctx, { role: 'assistant', content: '', source: 'device', at: Date.now() });
  if (perDay) return perDay;
  // "And a hat?" about the outfit just shown: put one in.
  const extra = history[history.length - 1]?.outfits?.length ? /^(?:and |maybe |plus |add |with )+(?:a |an |some )([a-z' -]+?)[\s?.!]*$/.exec(question.toLowerCase())?.[1] : undefined;
  const mine = extra ? meant(extra, ctx.wardrobe) : undefined;
  const seen = history[history.length - 1]?.outfits?.[0]?.itemIds.map(ctx.lookup).filter((i): i is Item => !!i) ?? [];
  const adds = mine ? ctx.wardrobe.filter((i) => !i.away && i.category === 'accessory' && mine.hit(i)) : [];
  if (adds.length && seen.length) {
    // Keep the outfit they're looking at, and put the one that suits it best on top.
    const on = seen.find((i) => adds.some((x) => x.id === i.id));
    const sets = adds.filter((i) => i !== on).map((i) => [...seen.filter((x) => x.shape !== i.shape), i]).sort((a, b) => scoreOutfit(b).score - scoreOutfit(a).score);
    const items = on ? seen : sets[0];
    const piece = on ?? items[items.length - 1];
    return { role: 'assistant', source: 'device', at: Date.now(), content: on ? `It already has one: the ${on.name.toLowerCase()}.${sets.length ? '' : ' It’s the only one you own.'}` : `The ${piece.name.toLowerCase()}, like this.`, outfits: [{ title: 'My pick', itemIds: items.map((i) => i.id) }], actions: [{ type: 'wear', label: 'Wearing it today', itemIds: items.map((i) => i.id) }], followUps: tweaks() };
  }
  if (mine && ctx.wardrobe.some(mine.hit)) question = `with my ${extra}`;
  // Nothing like it in the closet: show one to buy.
  else if (extra && shapeIn(extra) && ctx.shopNudges !== false) question = `which ${extra} should i buy`;
  // Only a piece or a color, "black skinny jeans": how to wear it.
  const only = photo ? undefined : justNamed(question);
  const two = photo || only ? undefined : listIn(question);
  // "Black boots and a navy coat": do they go?
  if (two?.names.length === 2 && !two.unknown.length && !namesIn(question) && two.names.some((n) => !ctx.wardrobe.some((i) => meant(n, ctx.wardrobe)?.hit(i)))) question = `do ${two.names.join(' and ')} go together`;
  if (only && !history[history.length - 1]?.picks?.length && !(only.color && /\bwear\b.*\bto a wedding\b/i.test([...history].reverse().find((t) => t.role === 'user')?.content ?? ''))) {
    const shown = !!history[history.length - 1]?.outfits?.length;
    if (only.color) question = `something ${colorsIn(only.name)[0]}`;
    else if (!shown || !ctx.wardrobe.some((i) => meant(only.name, ctx.wardrobe)?.hit(i))) question = `what goes with ${only.name}`;
  }
  if (!photo && history.length) {
    const { asked, had } = lastAsked(history, ctx.lookup);
    const plain = question.toLowerCase().replace(/’/g, "'").replace(/[?!.,]+/g, ' ').trim();
    const more = asked && had.picks ? aboutPicks(plain, asked, ctx, history, { role: 'assistant', content: '', source: 'device', at: Date.now() }) : undefined;
    if (more) return more;
    // After "interview tomorrow" and "no coat", "it's cold though" is still about the interview.
    const so = had.outfits ? thread('something else', history, ctx.wardrobe) : undefined;
    const whole = asked && carry(question, so?.start ?? asked, had);
    if (whole) {
      // "What if it rains" keeps what they already ruled out: no sweater stays no sweater.
      const left = so?.wish.without.length ? ctx.wardrobe.filter((i) => !so.wish.without.some((x) => x.hit(i))) : ctx.wardrobe;
      const tone = so?.wish.dress ? (so.wish.dress < 0 ? ', but not too formal' : ', but dressier') : '';
      const mine = canDress(left.filter((i) => !i.away)) ? { ...ctx, wardrobe: left } : ctx;
      const told = answerTo(`${whole}${tone}`, mine, undefined, []);
      // "What goes with my jeans", then "no jeans": they aren't the point anymore, and jeans from Shop aren't either.
      const back = left.length < ctx.wardrobe.length && told.outfits?.some((o) => o.itemIds.some((id) => { const i = ctx.lookup(id); return !!i && so!.wish.without.some((x) => x.hit(i)); }));
      return back ? answerTo(`what should i wear today, ${question}`, mine, undefined, []) : told;
    }
  }
  const q = question.toLowerCase();
  const all = ctx.wardrobe.filter((i) => !i.away);
  const first = wishIn(question, ctx.wardrobe);
  let pool = first.without.length ? all.filter((i) => !first.without.some((x) => x.hit(i))) : all;
  if (/\bbloated\b|\b(?:on )?my period\b|\bcramps\b/.test(q)) {
    const loose = pool.filter((i) => i.shape !== 'jeans' && i.shape !== 'heels' && !/slim|skinny|tight|fitted|bodycon/i.test(i.name));
    if (canDress(loose)) pool = loose;
  }
  // Shoes come off at the door, and nobody wants heels for that.
  if (/\bmosque\b|\bmasjid\b|\bjumm?u?'?ah\b/.test(q)) {
    const flat = pool.filter((i) => i.shape !== 'heels');
    if (canDress(flat)) pool = flat;
  }
  // Nobody wears heels on their own sofa.
  if (/\bat home\b/.test(q) && !/\b(?:work|host|party)/.test(q)) {
    const soft = pool.filter((i) => i.shape !== 'heels');
    if (canDress(soft)) pool = soft;
  }
  // Red wine and a cream sweater meet sooner or later.
  if (/\bwine tasting\b|\bspaghetti\b|\bcrawfish\b|\b(?:bbq|barbecue)\b/.test(q)) {
    const safe = pool.filter((i) => !['top', 'dress'].includes(i.category) || hexToHsl(i.color).l < 0.8);
    if (canDress(safe)) pool = safe;
  }
  if (MESSY.test(q)) {
    // Leave the good things hanging, one kind at a time, as long as an outfit is left.
    const plain = pool.filter((i) => !PRECIOUS(i));
    if (canDress(plain)) pool = plain;
    else for (const c of ['outerwear', 'accessory', 'top', 'shoes'] as const) {
      const fewer = pool.filter((i) => i.category !== c || !PRECIOUS(i));
      if (canDress(fewer)) pool = fewer;
    }
    // Pale trousers show everything.
    const dark = pool.filter((i) => i.category !== 'bottom' || i.shape === 'jeans' || hexToHsl(i.color).l < 0.6);
    if (canDress(dark)) pool = dark;
    const legs = pool.filter((i) => i.category !== 'dress' && i.shape !== 'skirt' && i.shape !== 'heels');
    if (canDress(legs)) pool = legs;
  }
  const base: AssistantTurn = { role: 'assistant', content: '', source: 'device', at: Date.now() };
  const nudges = ctx.shopNudges !== false;
  const seed = Date.now() % 997;
  const owned = new Set(ctx.wardrobe.map((i) => i.id));

  if (photo) {
    return {
      ...base,
      content: 'Reading photos needs the AI connection. You can add it to your closet, or browse Shop for something like it.',
      actions: [
        { type: 'addToCloset', label: 'Add to my closet' },
        ...(nudges ? [{ type: 'go' as const, label: 'Browse Shop', to: 'shop' as const }] : []),
        ...(ctx.canSearch ? [{ type: 'search' as const, label: 'Find it in stores', query: question || 'this piece' }] : []),
      ],
    };
  }

  if (/^(hi+|hiya|hey+|hello|yo|sup|good (morning|afternoon|evening))( there| hanger)?[ ,]*(what'?s (up|good)|wassup|sup|how are you( doing)?|how'?s it going)?[\s!.?]*$/.test(q))
    return { ...base, content: 'Hi! What are you getting dressed for?', followUps: ['What should I wear today?', 'Plan my week'] };
  if (/^(?:lol|lmao|lmfao|haha+|hehe+|rofl|💀|😂)[\s!.]*$/.test(q)) return { ...base, content: 'I try. What are we wearing?', followUps: ['What should I wear today?', 'Surprise me'] };
  if (/^(?:hm+|um+|uh+|ugh+|meh|idk|i don'?t know|nah|nope|no|not really|\?+|well)[\s!.?]*$/.test(q) && !history.length) return { ...base, content: 'Not sure? Start with where you’re going, or let me pick something for today.', followUps: ['What should I wear today?', 'Surprise me'] };
  if (/^what(?:'?s| is| day is)? (?:the )?(?:day|date|time|today'?s date)?\b.*\b(?:day|date|time) (?:is it|today)?\b/.test(q) && !/\bwear|night\b/.test(q)) {
    const now = new Date();
    return { ...base, content: /\btime\b/.test(q) ? `It’s ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Need something to wear?` : `It’s ${now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}. Need something to wear?`, followUps: ['What should I wear today?'] };
  }
  if (/^(?:you(?:'re| are)? (?:suck|useless|dumb|stupid|bad|terrible|trash|the worst|not helpful)|(?:fuck|screw) (?:you|this|off)|shut up|this (?:app )?(?:sucks|is (?:useless|dumb|stupid|trash|garbage|bad))|i hate (?:you|this app)|that'?s (?:wrong|dumb|stupid|not helpful))[\s!.]*$/.test(q)) return { ...base, content: 'Fair enough. Tell me what was off: the color, the fit, too dressy, too plain. Or name one piece you want to wear and I’ll build around it.' };
  if (/^((perfect|great|nice|ok(ay)?|cool|awesome|love it|amazing|good)[\s,!.]*)*(thanks?( you| u)?( so much| a lot)?|thx|ty|cheers)[\s!.]*$/.test(q)) return { ...base, content: 'Anytime.' };
  if (/^(?:(?:ok(?:ay)?|no|nah|hmm+|eh|well|actually|nvm)[\s,!.]*)*(?:maybe (?:later|another time|not|tomorrow)|not (?:now|today|right now|yet)|never ?mind|nvm|forget (?:it|about it)|i'?ll (?:think about it|see|pass)|let me think(?: about it)?|no thanks?(?: you)?)[\s!.]*$/.test(q)) return { ...base, content: 'No rush. I’m here when you’re getting dressed.', followUps: ['What should I wear today?'] };
  if (/^((perfect|great|nice|cool|awesome|amazing|love it|i love it|i like it|good|yes|yeah|ok(ay)?)[\s,!.]*)+$/.test(q)) {
    const on = [...history].reverse().find((t) => t.role === 'assistant')?.outfits?.[0]?.itemIds;
    return { ...base, content: on ? 'Good. Tell me when you put it on and I’ll remember it.' : 'Good. What’s next?', ...(on ? { actions: [{ type: 'wear' as const, label: 'Wearing the first today', itemIds: on }] } : {}) };
  }

  // "And the day after?" Another outfit, for the next day.
  const later = /^(?:and |ok |what about |how about |change |swap |redo |switch |another for |something else for |plan |what (?:should|do) i wear )*(?:on |for )?(?:the )?(day after(?: that| tomorrow)?|next day|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)[\s?.!]*$/.exec(q)?.[1];
  const shown = history.flatMap((t) => t.outfits?.map((o) => o.itemIds) ?? []);
  if (later && (shown.length || !/after|next/.test(later))) {
    const asked = [...history].reverse().find((t) => t.role === 'user')?.content ?? '';
    const day = weekdayIn(later === 'next day' ? 'day after' : later)!;
    const name = new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' });
    const { looks } = looksFor(pool, occasionIn(asked), seed, { ...NO_WISH, other: shown.length > 0 }, [], shown, sceneIn(asked));
    if (looks.length) {
      const ids = looks.map((o) => o.items.map((i) => i.id));
      return { ...base, content: `For ${name}: ${lower(describe(looks[0]))}`, outfits: ids.map((itemIds, n) => ({ title: n ? `Option ${n + 1}` : 'My pick', itemIds })), actions: [{ type: 'plan', label: `Plan the first for ${name}`, day, itemIds: ids[0] }], followUps: ['Plan my week', 'Something else'] };
    }
  }

  const about = photo ? undefined : thread(question, history, ctx.wardrobe);
  if (about) return change(about, all, base, seed);

  const straight = coatThere(q, pool, base) ?? chat(q, history, ctx, base) ?? closetAnswer(q, ctx, base) ?? choose(question, pool, base, seed);
  if (straight) return straight;
  // Asked about the necklace they own, not about necklaces.
  const mineToo = (pool.some((i) => i.shape === 'jewelry') && /\b(?:what|which) (?:necklace|jewel(?:le)?ry|earrings|bracelet|ring)\b/.test(q)) || first.keep.some((i) => i.shape === 'jewelry' || i.shape === 'tie') && !/\bhow (?:do|to|can)\b/.test(q);
  const known = mineToo ? undefined : knowHow(question);
  // "I'm short, what should I wear?" gets the advice and outfits that go with it.
  if (known && ((/\bi'?m\b/.test(q) && /\bwear\b|\boutfit|\bdress\b/.test(q)) || /^(smart|business) casual\b/.test(q)) && canDress(pool)) {
    const { looks } = looksFor(pool, occasionIn(q), seed, first, [], [], sceneIn(q));
    const ids = looks.map((o) => o.items.map((i) => i.id));
    if (ids.length) return { ...base, content: known, outfits: ids.map((itemIds, n) => ({ title: n ? `Option ${n + 1}` : 'My pick', itemIds })), actions: [{ type: 'wear', label: 'Wearing the first today', itemIds: ids[0] }], followUps: tweaks(first) };
  }
  if (known) return { ...base, content: known, followUps: ['What should I wear today?'] };

  // Wanting to buy less, or asking what isn't getting worn: always answer from the closet.
  const letGo = /\bget rid of|\bdonate|\bdeclutter|\bclean out\b|\bshould i (sell|toss|throw)|\b(throw|toss|give) (it |them |stuff |things |clothes )?(out|away)\b|\bclear out\b/.test(q);
  if (letGo || /buy less|stop buying|shop less|spend less|not wearing|not worn|don.?t wear|haven.?t (i )?worn|never wear|forgot|neglect|least worn|unworn|declutter|sitting in my|what i (already )?(own|have)/.test(q)) {
    if (!pool.length) return { ...base, content: 'Add your clothes first, and I’ll show you what’s getting forgotten.', actions: [{ type: 'go', label: 'Add clothes', to: 'closet' }] };
    const tracked = pool.some((i) => i.worn);
    if (letGo && !tracked)
      return {
        ...base,
        content: 'I can’t tell yet, because you haven’t logged what you wear. Tap “Wore it today” for a few weeks and I’ll name them. For now: anything that doesn’t fit, itches, or needs a repair you keep putting off can go.',
        followUps: ['What should I wear today?'],
      };
    const found = rediscover(pool, 3);
    const names = found.map((f) => f.item.name.toLowerCase());
    return {
      ...base,
      content: found.length
        ? letGo
          ? `Start with what you reach for least: your ${list(names)}. Wear each one once more. If you still don’t like it, let it go.`
          : `Wear what you have first. Your ${list(names)} ${found.length === 1 ? 'is' : 'are'} worn least, so here’s a way to wear each.`
        : 'Add a top, a bottom and shoes, and I’ll find new ways to wear them.',
      outfits: found.map((f) => ({ title: `Bring back the ${f.item.name.toLowerCase()}`, itemIds: f.look.items.map((i) => i.id) })),
      actions: found[0] ? [{ type: 'wear', label: 'Wearing the first today', itemIds: found[0].look.items.map((i) => i.id) }] : [],
    };
  }

  // "Find cheaper alternatives to the off-white chunky sneakers (about $135)"
  if (/cheaper|less expensive|lower price|alternative/.test(q)) {
    const ref = [...ctx.shop].sort((a, b) => b.name.length - a.name.length).find((i) => q.includes(i.name.toLowerCase()));
    const cap = budgetIn(q) ?? (ref && priceValue(ref));
    const cands = ctx.shop
      .filter((i) => !owned.has(i.id) && i.id !== ref?.id && priceValue(i) != null && (cap == null || priceValue(i)! < cap) && (!ref || (i.category === ref.category && (i.shape === ref.shape || i.styles.some((x) => ref.styles.includes(x))))))
      .map((i) => ({ i, s: matchStats(i, ctx.wardrobe) }))
      .sort((a, b) => Number(b.i.shape === ref?.shape) - Number(a.i.shape === ref?.shape) || priceValue(a.i)! / Math.max(1, a.s.outfits) - priceValue(b.i)! / Math.max(1, b.s.outfits))
      .slice(0, 3);
    return {
      ...base,
      content: cands.length
        ? `Cheaper than the ${ref ? ref.name.toLowerCase() : 'one you picked'}${cap != null ? ` (${money0(cap)})` : ''}, and they still work with your clothes.`
        : `Nothing in Shop is cheaper${ref ? ` than the ${ref.name.toLowerCase()}` : ''} right now.`,
      picks: cands.map(({ i, s }) => ({
        itemId: i.id,
        reason: `${money0(priceValue(i)!)}${cap != null ? `, ${money0(Math.round(cap - priceValue(i)!))} less` : ''}. ${s.outfits ? `${countOutfits(s.outfits, 'new outfit')} with your clothes.` : 'Harder to style with what you own.'}`,
      })),
      actions: [{ type: 'go', label: 'See all in Shop', to: 'shop' }],
    };
  }

  if (nudges && /\b(gift|present) for\b|\bfor my (girlfriend|boyfriend|mom|mum|dad|sister|brother|wife|husband|friend)\b(?!['’]?s\b)/.test(q)) {
    const cap = budgetIn(q);
    const picks = ctx.shop.filter((i) => i.category === 'accessory' && i.shape !== 'belt' && (cap == null || (priceValue(i) != null && priceValue(i)! <= cap)));
    const sporty = /\b(golf|sports?|running|baseball|tennis|hik(?:ing|es)|gym|outdoors?|fishing)\b/.test(q);
    const wants = colorsIn(q);
    const rank = (i: Item) => (wants.some((c) => i.name.toLowerCase().includes(c)) ? -2 : 0) - (sporty && /cap|beanie/i.test(i.name) ? 1 : 0);
    const said = new Set([...history].slice(-2).flatMap((t) => t.picks ?? []).map((p) => p.itemId));
    const kinds = [...picks].sort((a, b) => rank(a) - rank(b)).filter((i, n, all) => all.findIndex((x) => x.shape === i.shape) === n).sort((a, b) => rank(a) - rank(b)).filter((i) => !/something else|show me more/.test(q) || !said.has(i.id)).slice(0, 3);
    return {
      ...base,
      content: kinds.length ? 'I only know your closet, not theirs, so these are safe: no size to guess.' : 'I only know your closet, not theirs. A scarf or a bag is safe, since there’s no size to guess.',
      picks: kinds.map((i) => ({ itemId: i.id, reason: priceValue(i) != null ? money0(priceValue(i)!) : 'No size needed' })),
      actions: [{ type: 'go', label: 'See all in Shop', to: 'shop' }],
    };
  }

  // Shopping questions, including a budget.
  if (/^(show|find|get) me (?!.*\bmy\b|.*\boutfit|.*\blook)|\bbest .* for me\b|\bbuy|(?<!coffee |barber )\bshop(s|ping)?\b|\bneed\b(?! (help|an outfit|something (?:to|that i can|i can) wear|to))|recommend|missing|get next|add to my|new piece|\bgift|purchase|budget|cheap|afford|\bhave (?:only |like |about )?\$?\d+ ?(?:dollars|bucks|\$)|\bhave (?:only |like |about )?\$\d+|worth (?:getting|it|the money)|\bshould i get (?!dressed|changed|ready|my\b|rid|a hair|out)|piece would|under \$?\d|\b(?:more than|over|up to|less than|below) (?:like |about )?\$\d|\bfind me\b|looking for|where can i (get|find)/.test(q)) {
    if (!nudges) {
      const found = rediscover(pool, 1)[0];
      return {
        ...base,
        content: found
          ? `You turned shopping suggestions off, so here’s something new from what you own: ${lower(describe(found.look))}`
          : 'You turned shopping suggestions off. Add your clothes and I’ll find new ways to wear them.',
        outfits: found ? [{ title: `Bring back the ${found.item.name.toLowerCase()}`, itemIds: found.look.items.map((i) => i.id) }] : [],
        actions: found ? [{ type: 'wear', label: 'Wearing it today', itemIds: found.look.items.map((i) => i.id) }] : [{ type: 'go', label: 'Add clothes', to: 'closet' }],
      };
    }
    const budget = budgetIn(q);
    const value = budget != null || /cheap|value|afford|student|tight/.test(q);
    // "Shoes under $100", "find me a rain jacket": only that kind.
    // "A jacket, not leather" rules the leather ones out.
    const NOT = /,? *\b(?:but not|not|no|without|nothing|isn'?t|aren'?t|non)[ -](?:too |in |made of |real )?(leather|suede|denim|linen|wool|silk|satin|corduroy|velvet|canvas|puffer|black|white|brown|navy|grey|gray|red|green|blue|beige|pink|tan|cream|heels?)\b/g;
    const bans = [...q.matchAll(NOT)].map((m) => m[1].replace('gray', 'grey').replace(/^heels$/, 'heel'));
    const banned = (i: Item) => bans.some((b) => i.name.toLowerCase().includes(b) || colorName(i.color).toLowerCase().includes(b));
    let wantq = q.replace(NOT, ' ').replace(/\s+/g, ' ').trim();
    // "Not a jacket" rules out a whole kind.
    const NOKIND = /,? *\b(?:but not|not|no|without|anything but|except|other than) (?:a |an |another |any |more )*((?:t-?shirts?|tees?|shirts?|tops?|sweaters?|hoodies?|jackets?|coats?|jeans|trousers|pants|shorts|skirts?|dress(?:es)?|shoes|sneakers|boots|loafers|sandals|bags?|hats?|belts?|scar(?:f|ves)|accessories))\b/g;
    const kinds = [...wantq.matchAll(NOKIND)].flatMap((m) => meant(m[1], []) ?? []);
    if (kinds.length) {
      ctx = { ...ctx, shop: ctx.shop.filter((i) => !kinds.some((k) => k.hit(i))) };
      wantq = wantq.replace(NOKIND, ' ').trim();
    }
    const kind = meant(wantq.replace(/\b(go(es)?|wear|pair|match(es)?|work) with .*/, ''), []);
    if (kind) {
      const rain = /\brain|waterproof/.test(q);
      // A trench is a coat, but not for January.
      const warm = /\b(?:winter|warm|warmer|heavy|snow)\b[a-z ]*\b(?:coat|jacket)s?\b|\b(?:coat|jacket)s?\b.*\b(?:snow\w*|winter|freezing|the cold|ski\w*)\b/.test(q);
      const fits = (i: Item) => (rain && i.category === 'outerwear' ? /rain|trench|waterproof|parka|anorak|shell/i.test(i.name) : warm && i.category === 'outerwear' ? /puffer|parka|wool|overcoat|down|shearling|quilted/i.test(i.name) && i.shape !== 'blazer' : kind.hit(i) && !rain && !warm);
      // The recommender knows their taste, so its order wins.
      const pickBy = (ok: (i: Item) => boolean) => shopPicks({ ...ctx, maxPrice: budget ?? ctx.maxPrice }, ctx.shop.length)
        .filter((p) => ok(p.item) && !banned(p.item) && !owned.has(p.item.id) && (budget == null || (priceValue(p.item) != null && priceValue(p.item)! <= budget)))
        .slice(0, 3)
        .map((p) => ({ i: p.item, n: p.outfits }));
      // "A leather jacket" is about the leather, when Shop has one.
      const made = /\b(leather|suede|denim|linen|wool|silk|satin|corduroy|velvet|cashmere|canvas|puffer|trench|bomber|chelsea|cargo|pleated|slip|midi|maxi|floral|striped|running|chunky|platform)\b/.exec(wantq)?.[1];
      const exact = made && !rain ? pickBy((i) => kind.hit(i) && i.name.toLowerCase().includes(made)) : [];
      let found = exact.length ? exact : pickBy(fits);
      // No black belt, but there is a brown one.
      const tint = !found.length && !rain ? colorsIn(wantq)[0] : undefined;
      const any = tint ? meant(wantq.replace(new RegExp(`\\b${tint}\\b`, 'g'), ''), []) : undefined;
      // Lavender is purple enough, and an olive bomber is a green jacket.
      const kin = any && tint ? pickBy((i) => any.hit(i) && !!familyOf(tint)?.includes(colorName(i.color))) : [];
      if (any) found = kin.length ? kin : pickBy(any.hit);
      const limit = budget != null ? ` under ${money0(budget)}` : '';
      // Nothing in the budget: say what the closest one costs.
      const over = !found.length && budget != null
        ? shopPicks({ ...ctx, maxPrice: undefined }, ctx.shop.length).filter((p) => (fits(p.item) || (!!any && any.hit(p.item))) && !owned.has(p.item.id) && priceValue(p.item) != null).sort((a, b) => priceValue(a.item)! - priceValue(b.item)!)[0]
        : undefined;
      if (over) found = [{ i: over.item, n: over.outfits }];
      const one = found[0]?.i;
      const does = one && matchStats(one, ctx.wardrobe);
      // "Is it worth buying a blazer?" wants a yes or a no.
      const unsure = /\bshould i (?:buy|get)\b|\bworth (?:it|buying|getting|the money)\b|\bdo i (?:really )?need (?:a|an|another|new)\b/.test(q);
      const verdict = one && does && !over && unsure;
      const same = unsure && (colorsIn(q).length || /\banother\b|\bnew\b/.test(q) || !found.length) ? ctx.wardrobe.find(kind.hit) : undefined;
      if (same) return { ...base, content: `I’d skip ${many(kind.word) ? 'them' : 'it'}. Your ${same.name.toLowerCase()} already ${many(same.name) ? 'do' : 'does'} that job. Something different would give you more outfits.`, followUps: ['What should I buy next?'] };
      const them = one && many(one.name);
      // Not in Shop, or not in that color: judge the piece they have in mind.
      if (unsure && (!found.length || any) && ctx.wardrobe.length >= 8) {
        const idea = pieceFrom(kind.word, 'idea');
        const s = idea && matchStats(idea, ctx.wardrobe);
        if (idea && s) {
          const p = many(kind.word);
          return { ...base, content: s.outfits >= 8 ? `Yes, if you like ${p ? 'them' : 'it'}. ${p ? `${kind.word[0].toUpperCase()}${kind.word.slice(1)} go` : `${aOr(kind.word).replace(/^a/, 'A')} goes`} with ${plural(s.partners, 'piece')} you own and ${p ? 'make' : 'makes'} ${countOutfits(s.outfits, 'new outfit')}.` : s.outfits ? `Only if you love ${p ? 'them. They make' : 'it. It makes'} just ${countOutfits(s.outfits, 'outfit')} with what you own.` : `I’d skip ${p ? 'them. They don’t' : 'it. It doesn’t'} go with much of what you own.`, actions: ctx.canSearch ? [{ type: 'search', label: 'Search stores for it', query: kind.word }] : [{ type: 'go', label: 'See all in Shop', to: 'shop' }] };
        }
      }
      const twin = one && (verdict || warm) ? (warm ? ctx.wardrobe.find(fits) : similarOwned(one, ctx.wardrobe)[0] ?? ctx.wardrobe.find((i) => i.shape === one.shape && colorName(i.color) === colorName(one.color))) : undefined;
      const count = does ? `${plural(does.partners, 'piece')} you own` : '';
      const said =
        over ? `Nothing like that${limit} right now. The closest ${many(one!.name) ? 'are' : 'is'} the ${one!.name.toLowerCase()} at ${money0(priceValue(one!)!)}.`
        : twin ? (verdict ? `I’d skip it. Your ${twin.name.toLowerCase()} already ${many(twin.name) ? 'do' : 'does'} that job.` : `Your ${twin.name.toLowerCase()} already ${many(twin.name) ? 'cover' : 'covers'} that. If you want another, this one is warm too.`)
        : verdict && ctx.wardrobe.length < 8 ? `${does.partners ? `${them ? 'They go' : 'It goes'} with ${count}. ` : ''}Add more of your clothes and I can give you a real yes or no.`
        : verdict ? (does.outfits >= 8 ? `Yes, if you like ${them ? 'them. They go' : 'it. It goes'} with ${count} and ${them ? 'make' : 'makes'} ${countOutfits(does.outfits, 'new outfit')}.` : does.outfits ? `Only if you love ${them ? 'them. They make' : 'it. It makes'} just ${countOutfits(does.outfits, 'outfit')} with what you own.` : `I’d skip ${them ? 'them. They don’t' : 'it. It doesn’t'} go with much of what you own.`)
        : kin.length && one && does?.partners ? `The ${one.name.toLowerCase()} ${them ? 'are' : 'is'} the closest to ${tint}, and ${them ? 'go' : 'goes'} with ${count}.`
        : found.length === 1 && does?.partners ? `The ${one.name.toLowerCase()} ${many(one.name) ? 'go' : 'goes'} with ${count}.`
        : undefined;
      return {
        ...base,
        content: said && (!any || over || kin.length) ? said : any && found.length ? `Not in ${tint} right now, but ${found.length === 1 ? 'this one works' : 'these work'} with your clothes.` : found.length ? `${found.length === 1 ? 'This' : 'These'} would work hardest with your clothes${limit}.` : `Nothing like that${limit} in Shop right now.`,
        picks: found.map(({ i, n }) => ({ itemId: i.id, reason: n ? `${countOutfits(n, 'new outfit')} with your clothes` : 'A new direction for your closet' })),
        actions: ctx.canSearch ? [{ type: 'search', label: 'Search stores for more', query: question }] : [{ type: 'go', label: 'See all in Shop', to: 'shop' }],
      };
    }
    // "What am I missing?" is about holes, not about the piece with the biggest number.
    const asksGaps = /\bmissing\b|\bgaps?\b|\bessentials?\b|\bbasics\b|\bwhat do i (still |really )?need\b|\bcomplete my\b/.test(q) || (ctx.wardrobe.length < 3 && !value && !sceneIn(q).season);
    // Heels and blouses are a guess for someone whose closet has nothing like them, so the rest goes first.
    const dressier: Shape[] = ['heels', 'flats', 'skirt', 'dress', 'blouse', 'jumpsuit'];
    const guess = (i: Item) => dressier.includes(i.shape) && !ctx.wardrobe.some((o) => dressier.includes(o.shape));
    const gaps = asksGaps && budget == null ? gapsIn(ctx.wardrobe, sceneIn(q).season).slice(0, 3) : [];
    if (gaps.length) {
      const ranked = shopPicks({ ...ctx }, ctx.shop.length);
      const found = gaps.map((g) => ranked.find((p) => g.hit(p.item) && !guess(p.item)) ?? ranked.find((p) => g.hit(p.item))).filter((p, n, l): p is RecPick => !!p && l.indexOf(p) === n);
      const what = list(gaps.map((g) => g.say));
      return {
        ...base,
        content: `${what.charAt(0).toUpperCase()}${what.slice(1)}. ${gaps.length > 1 ? 'With those' : 'With that'} you’d be ready for ${sceneIn(q).season ?? 'most things'}.${ctx.shopNudges !== false && found.length ? ' Shop has these.' : ''}`,
        picks: ctx.shopNudges === false ? [] : found.map((p) => ({ itemId: p.item.id, reason: p.reasons.join('. ') })),
        actions: ctx.canSearch ? [{ type: 'search', label: 'Search stores for more', query: gaps[0].say.replace(/^a (few |pair of )?/, '') }] : [{ type: 'go', label: 'See all in Shop', to: 'shop' }],
        followUps: ['Something cheaper', 'What would it go with?'],
      };
    }
    const toasty = /\bwarm|\bcozy/.test(q);
    const plain = !value && !toasty && !sceneIn(q).season;
    let picks = shopPicks({ ...ctx, maxPrice: budget ?? ctx.maxPrice }, value || toasty || plain ? ctx.shop.length : 3);
    if (toasty) picks = picks.filter((p) => warmth([p.item]) >= 2).slice(0, 3);
    const when = sceneIn(q).season;
    const against = when === 'winter' || when === 'fall' ? 'summer' : when === 'summer' ? 'winter' : undefined;
    if (when) picks = shopPicks({ ...ctx, maxPrice: budget ?? ctx.maxPrice }, ctx.shop.length).filter((p) => p.item.seasons.includes(when) && !(against && p.item.seasons.includes(against))).slice(0, value ? 24 : 3);
    if (budget != null) picks = picks.filter((p) => priceValue(p.item) != null && priceValue(p.item)! <= budget);
    // A hat goes with everything, but it isn't what $100 is for: clothes and shoes count for more than extras.
    const worth = (p: RecPick) => ((priceValue(p.item) ?? 999) ** 0.6) / Math.max(1, p.outfits * (p.item.category === 'accessory' ? 0.25 : 1));
    const lacks = value || plain ? gapsIn(ctx.wardrobe, when) : [];
    const need = (p: RecPick) => (lacks.findIndex((g) => g.hit(p.item)) + 1 || 99);
    if (value) picks = picks.filter((p) => p.outfits).sort((a, b) => Number(guess(a.item)) - Number(guess(b.item)) || need(a) - need(b) || worth(a) - worth(b)).filter((p, n, l) => l.findIndex((x) => x.item.shape === p.item.shape) === n).slice(0, 3);
    // What's missing comes before one more of the same, and a hat before neither.
    if (plain) picks = [...picks].sort((a, b) => Math.min(need(a), 98) - Math.min(need(b), 98) || Number(a.item.category === 'accessory') - Number(b.item.category === 'accessory')).filter((p, n, l) => need(p) === 99 || l.findIndex((x) => need(x) === need(p)) === n).slice(0, 3);
    const missing = plain && picks[0] ? lacks.find((g) => g.hit(picks[0].item)) : undefined;
    const top = picks[0];
    return {
      ...base,
      content: !picks.length
        ? budget != null
          ? `Nothing in Shop under ${money0(budget)} adds much to your closet yet.`
          : 'Nothing here beats what you already own.'
        : value && top && priceValue(top.item) != null
          ? `Best value${budget != null ? ` under ${money0(budget)}` : ''}: the ${top.item.name.toLowerCase()} ${many(top.item.name) ? 'add' : 'adds'} ${countOutfits(top.outfits)} for ${money0(priceValue(top.item)!)}${lacks.some((g) => g.hit(top.item)) ? `, and you don’t own ${lacks.find((g) => g.hit(top.item))!.say} yet` : ''}.`
          : asksGaps && budget == null
            ? `Nothing big is missing${when ? ` for ${when}` : ''}. These would add the most outfits.`
            : missing
              ? `Start with the ${picks[0].item.name.toLowerCase()}: you don’t own ${missing.say.replace(/^a few /, 'any ')} yet.`
              : 'These add the most outfits to what you own.',
      picks: picks.map((p) => ({ itemId: p.item.id, reason: p.reasons.join('. ') })),
      actions: ctx.canSearch
        ? [{ type: 'search', label: 'Search stores for more', query: top ? `${colorName(top.item.color)} ${SHAPES[top.item.shape].label}` : 'wardrobe basics' }]
        : [{ type: 'go', label: 'See all in Shop', to: 'shop' }],
      ...(picks.length ? { followUps: ['Something cheaper', 'What would it go with?'] } : {}),
    };
  }

  if (!/\bwear\b|\b(?:outfits?|look|clothes) (?:for|on) (?:a |the |my )?(?:\w+ )?(?:flight|plane|airport)\b/.test(q) && (/\b(going|go|flying|off|headed|heading) to\b/.test(q) && (tripDays(q) ?? 0) > 1 && !/work|school|gym/.test(q) || /\bpack(?!s?\b.{0,3}of)|\b(?:road|day)?trips?\b|\btravel|\b(on|for|my|our|summer|winter|beach|ski|city) holidays?\b(?! (party|dinner|outfit))|vacation|getaway|flying|flight/.test(q))) {
    const days = tripDays(q);
    const place = placeIn(question);
    const occ = OCCASIONS.find(([re]) => re.test(q))?.[1];
    const occasions: Style[] | undefined = occ ? (occ === 'formal' ? ['casual', 'formal'] : occ === 'smart' ? ['smart', 'casual'] : [occ]) : undefined;
    const what = `${days ? `${days}-day ` : ''}${place ? `trip to ${place}` : 'trip'}`;
    const season = sceneIn(question).season ?? currentSeason();
    const asked = { days: Math.min(days ?? 5, 14), occasions: occasions ?? (['casual'] as Style[]), season };
    let plan = planTrip(pool, { ...asked, light: true });
    // "Only one pair of shoes": the pair that does the most days, and nothing else on the list for feet.
    const onePair = /\b(?:one|1|single) pair\b/.test(q);
    let others: string[] = [];
    if (onePair && plan) {
      const pairs = plan.pieces.filter((i) => i.category === 'shoes');
      const days = (s: Item) => plan!.days.filter((d) => d.items.some((i) => i.id === s.id)).length;
      const best = [...pairs].sort((a, b) => days(b) - days(a))[0];
      others = ctx.wardrobe.filter((i) => i.category === 'shoes' && i.id !== best?.id).map((i) => i.id);
      plan = planTrip(pool.filter((i) => !others.includes(i.id)), { ...asked, light: true }) ?? plan;
    }
    const go = { type: 'go' as const, label: 'Open the packing list', to: 'pack' as const, pack: { ...asked, packed: [], skip: ctx.wardrobe.filter((i) => first.without.some((x) => x.hit(i)) || others.includes(i.id)).map((i) => i.id) } };
    const without = first.without.length ? `, no ${list([...new Set(first.without.map((x) => x.word))])}` : '';
    const sky = { summer: 'warm weather', winter: 'the cold', spring: 'spring', fall: 'fall weather' }[season];
    if (!plan) return { ...base, content: `Your closet can’t cover a ${what} yet. Add ${stillNeeds(ctx.wardrobe) || 'a few more pieces'} and I’ll pack it for you.`, actions: [go] };
    return {
      ...base,
      content: `${plan.pieces.length} pieces for ${days ? `${days} ${days === 1 ? 'day' : 'days'}` : 'five days'}${place ? ` in ${place}` : ''}${occasions ? `, ${occasions.join(' and ')}` : ''}, picked for ${sky}${without}${onePair ? ', with one pair of shoes' : ''}. Tick them off as you pack.`,
      pieces: plan.pieces.map((i) => i.id),
      actions: [go],
      followUps: ['What should I wear on the plane?'],
    };
  }

  if (/\bcapsule\b/.test(q) && canDress(pool)) {
    const plan = planTrip(pool, { days: 7, occasions: ['casual', 'smart'], season: sceneIn(q).season ?? currentSeason(), light: true });
    if (plan)
      return {
        ...base,
        content: `Start with these ${plan.pieces.length}: ${list(plan.pieces.map((i) => i.name.toLowerCase()))}. Together they make ${countOutfits(plan.combos, 'good outfit')}.`,
        outfits: plan.days.slice(0, 3).map((d, n) => ({ title: `Outfit ${n + 1}`, itemIds: d.items.map((i) => i.id) })),
        followUps: ['What am I missing?', 'Plan my week'],
      };
  }

  if (!canDress(pool)) {
    return {
      ...base,
      content: ctx.wardrobe.length ? `Add ${stillNeeds(pool) || 'a few more pieces'}, and I’ll put outfits together. You can just tell me, like “I own black jeans and white sneakers”.` : 'Your closet is empty. Tell me what you own, like “a white tee, blue jeans and black boots”, or add photos, and I’ll put outfits together.',
      actions: [{ type: 'go', label: 'Add clothes', to: 'closet' }],
    };
  }

  if (isWeek(q)) {
    // "My white sneakers all week": those every day, and everything else changes around them.
    const all = first.keep;
    const around = all.length ? pool.filter((i) => all.includes(i) || !all.some((k) => k.category === i.category)) : pool;
    return canDress(around) ? weekAnswer(around, occasionIn(q), seed, base, all.length ? `Your ${list(all.map((i) => i.name.toLowerCase()))} every day. ` : '', NO_WISH, undefined, howMany(q)) : weekAnswer(pool, occasionIn(q), seed, base, '', NO_WISH, undefined, howMany(q));
  }
  if (/\bweekend\b/.test(q) && !occasionIn(q)) {
    const on = weekendDays(/\b(3|three)\b/.test(q) ? 3 : 2);
    if (on.length > 1) return weekAnswer(pool, undefined, seed, base, '', NO_WISH, on);
  }

  // "Which jacket?", "pick shoes for me": answer with that piece, inside a whole outfit.
  // Just "which shoes?", with no outfit on screen.
  const bare = /^(?:ok(?:ay)?,? |so,? |and |then |but )*(?:which|what|what about(?: the)?|and) ([a-z]+)(?: then| with (?:it|that|this|them)| though)?[?.! ]*$/.exec(q)?.[1];
  const bareKind = bare && !/^(?:outfit|else|now|next|color|colour|day|time|size|weather)s?$/.test(bare) ? WORDS.find(([re]) => re.test(bare)) : undefined;
  const asked = bareKind ? bare : (/\b(?:which|what|pick|choose|find|suggest)(?: (?:a|an|me|some|out|my|the|pair of|good))* ([a-z]+)(?: (?:should|do|can|could|would) i (?:wear|take|bring|use|put on|pick)\b| for me\b| (?:for|to wear|today|tonight)\b)/.exec(q)?.[1] ?? /\bhelp me (?:pick|choose|find)(?: out)? (?:a|an|some|my|the)(?: pair of)? ([a-z]+)[?.! ]*$/.exec(q)?.[1] ?? /^(?:an? |some |good |nice |the |best )*(shoes|sneakers|boots|heels|jacket|coat|blazer|top|shirt|pants|trousers|skirt|bag|purse|hat|belt|tie|jewelry) for (?!my |this )\w/.exec(q)?.[1]);
  const sort = asked && !/^(outfit|look|clothes|thing|color|colour)s?$/.test(asked) ? WORDS.find(([re]) => re.test(asked)) : undefined;
  if (sort && !first.keep.length) {
    const near = (i: Item) => sort[2](i) || (/jacket|coat/.test(sort[1]) && i.category === 'outerwear');
    const mine = pool.filter(near);
    const plural = /s$/.test(asked!) ? asked! : `${asked}s`;
    if (!mine.length) return { ...base, content: `You don’t own any ${plural} yet.`, actions: [{ type: 'go', label: 'See Shop', to: 'shop' }], followUps: ['What am I missing?', 'What should I wear today?'] };
    const { looks, relaxed } = looksFor(pool.filter((i) => near(i) || !mine.some((m) => m.category === i.category && i.category !== 'accessory')), occasionIn(q), seed, first, mine.length === 1 ? mine : [], [], sceneIn(question));
    const look = looks.find((o) => o.items.some(near)) ?? looksFor(pool, occasionIn(q), seed, first, [mine[0]], [], sceneIn(question)).looks[0];
    const it = look?.items.find(near);
    if (it) {
      const rest = [look, ...looks.filter((o) => o !== look && o.items.some(near) && !o.items.includes(it))].slice(0, 2);
      return {
        ...base,
        content: `${mine.length === 1 ? 'You have one: the' : 'The'} ${it.name.toLowerCase()}. ${shortOf(occasionIn(q), relaxed)}${describe(look, true)}`,
        outfits: rest.map((o, n) => ({ title: n ? 'Or this' : 'My pick', itemIds: o.items.map((i) => i.id) })),
        actions: [{ type: 'wear', label: 'Wearing the first today', itemIds: look.items.map((i) => i.id) }],
        followUps: tweaks(first),
      };
    }
  }


  // "New ways to wear my white cotton tee": every outfit has to include it.
  const scene = /\bmonochrom|\btonal\b|\bone colou?r\b/.test(q) && !colorsIn(q).length ? oneColor(pool, sceneIn(question)) : sceneIn(question);
  let keep = first.keep.filter((i) => pool.includes(i));
  // "What color goes with olive?" is about the color, whether or not anything here is olive.
  // "What colors go with my chinos?" is about their color, and then about them.
  const asked1 = /\b(?:what|which) (?:other )?colou?rs?\b/.test(q) ? keep[0] : undefined;
  const itsColor = asked1 && (asked1.shape === 'jeans' ? 'denim' : colorName(asked1.color).toLowerCase().split(' ').pop()!);
  const next = colorsWith(question) ?? (itsColor ? colorsWith(`what goes with ${itsColor}`) : undefined);
  if (next) {
    const mine = asked1 ? [asked1] : pool.filter(meant(next.color, [])?.hit ?? (() => false));
    const { looks } = mine.length ? looksFor(pool, undefined, seed, first, [mine[0]], [], scene) : { looks: [] };
    return { ...base, content: `${next.say}${looks.length ? ` Like this, with your ${mine[0].name.toLowerCase()}.` : ''}`, outfits: looks.slice(0, 2).map((o, n) => ({ title: n ? 'Or this' : 'My pick', itemIds: o.items.map((i) => i.id) })), followUps: ['What should I wear today?'] };
  }
  // "What goes with a pink shirt?" when there is none: show it with one from Shop.
  // A leather jacket isn't the denim one: say it's missing before dressing around it.
  const made = /\bmy\b/.test(question.toLowerCase()) ? null : /\b(?:with|over|under|style|wear|rock|pair|match(?:es)?) (?:with )?(?:a |an |some )?((?:(?!with\b|a\b|an\b|some\b)[a-z]+ )?(leather|suede|corduroy|cargo|linen|velvet|flannel|silk|satin|puffer|bomber|denim|tweed|cashmere) (?:jacket|coat|blazer|vest|shirt|tee|top|skirt|dress|pants|trousers|jeans|shorts|sweater|sneakers|boots|loafers|shoes|bag|belt))s?\b/.exec(question.toLowerCase());
  const plainKind = made ? meant(made[1], []) : undefined;
  // Nor is the camel coat a trench, a crewneck a turtleneck or a beanie a beret.
  const sort1 = made || /\bmy\b/.test(question.toLowerCase()) ? null : /\b(?:with|over|under|style|wear|rock|pair|match(?:es)?) (?:with )?(?:a |an |some |the )?(turtleneck|trench(?: coat)?|peacoat|parka|beret|polo(?: shirt)?|henley|kimono|corset|windbreaker|cowboy boots|combat boots|chelsea boots|rain boots|ankle boots|knee[- ]high boots|flannel|overalls|fleece|bomber|quarter[- ]zip|mules|espadrilles|ballet flats)s?\b/.exec(question.toLowerCase());
  const kin = sort1 ? meant(sort1[1], [])  : undefined;
  const root = sort1?.[1].split(/[ -]/)[0] ?? '';
  const unowned = sort1 && (kin || shapeIn(sort1[1])) && !ctx.wardrobe.some((i) => i.name.toLowerCase().includes(root)) ? { word: sort1[1], hit: (i: Item) => i.name.toLowerCase().includes(root) && (!kin || kin.hit(i)) } : undefined;
  const missing = unowned ?? (made && plainKind && !ctx.wardrobe.some((i) => plainKind.hit(i) && i.name.toLowerCase().includes(made[2])) && !(made[2] === 'denim' && ctx.wardrobe.some((i) => plainKind.hit(i) && /denim|indigo/i.test(colorName(i.color)))) ? { word: made[1], hit: (i: Item) => plainKind.hit(i) && i.name.toLowerCase().includes(made[2]) } : undefined);
  if (missing) keep = [];
  const wanted = !missing && !first.keep.length && (/\b(?:go(?:es)?|wear|pair|style|what|which|something|anything|outfits?|looks?)\b.*\b(?:with|over|under) (?:a |an |my |the )?([a-z' -]+)/.exec(first.rest) ?? /^(?:a |an |some |the best |best |which |what )?(?:shoes|jacket|coat|top|shirt|bag|belt|pants|trousers|sweater|boots|heels|jewelry|necklace|tie) for (?:a |an |my |the )([a-z' -]+)/.exec(first.rest) ?? /\bhow (?:do|should|can|would) (?:i|you) (?:style|wear|pair|rock) (?:a |an |my |the )?([a-z' -]+)/.exec(first.rest) ?? /\b(?:what|which)\b.*\bmatch(?:es)? (?:a |an |my |the )?([a-z' -]+)/.exec(first.rest))?.[1];
  const kindOf = missing ?? (wanted ? meant(wanted, ctx.wardrobe) : undefined);
  if (kindOf) keep = pool.filter(kindOf.hit).slice(0, 1);
  // "Something with jeans and boots" means both.
  const both = /\bwith (.+)/.exec(first.rest)?.[1].split(/\s*(?:,|\band\b|\+)\s*/).filter((w) => WORDS.some(([re]) => re.test(w))).map((w) => meant(w, pool)) ?? [];
  const named = both.flatMap((m) => pool.find((i) => !!m && m.hit(i)) ?? []).filter((i, n, l) => l.findIndex((x) => x.category === i.category) === n);
  if (both.length > 1 && named.length === both.length) keep = named;
  if (kindOf && !keep.length) {
    const stand = ctx.shop.find(kindOf.hit);
    // "A midi skirt with boots": no boots here, but the skirt still has to be in it.
    const subject = /^(.+?) (?:with|and) /.exec(first.rest)?.[1];
    const kept = subject && stand ? pool.find((i) => i.category !== stand.category && !!meant(subject, pool)?.hit(i)) : undefined;
    const { looks } = stand ? looksFor([...pool, stand], occasionIn(first.rest), seed, first, kept ? [stand, kept] : [stand], [], scene) : { looks: [] };
    if (stand && looks.length)
      return {
        ...base,
        content: `You don’t own ${aOr(kindOf.word)} yet, so I used the ${stand.name.toLowerCase()} from Shop to show it. ${describe(looks[0], true)}`,
        outfits: looks.map((o, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds: o.items.map((i) => i.id) })),
        followUps: ['What should I wear today?'],
      };
    // Not in Shop either: picture one, dress around it, and say so.
    const shape = shapeIn(kindOf.word) ?? (Object.keys(SHAPES) as Shape[]).find((x) => kindOf.hit({ id: '', name: kindOf.word, shape: x, category: SHAPES[x].category, color: tintOf(kindOf.word), styles: [], seasons: [], addedAt: 0 }));
    if (shape && !stand) {
      const dream: Item = { id: 'dream', name: kindOf.word, shape, category: SHAPES[shape].category, color: tintOf(kindOf.word), styles: stylesFor(shape, kindOf.word), seasons: [], addedAt: 0 };
      const around = looksFor([...pool, dream], occasionIn(first.rest) ?? (['dress', 'skirt', 'heels', 'blazer'].includes(shape) ? 'smart' : undefined), seed, first, [dream], [], scene).looks.slice(0, 1).map((o) => o.items.filter((i) => i !== dream));
      if (around[0]?.length)
        return { ...base, content: `You don’t own ${aOr(kindOf.word)} yet. With ${/s$/.test(kindOf.word) && !/dress$/.test(kindOf.word) ? 'them' : 'one'}, I’d wear your ${list(around[0].map((i) => i.name.toLowerCase()))}.`, outfits: around[0].length > 1 ? [{ title: `To go with ${aOr(kindOf.word)}`, itemIds: around[0].map((i) => i.id) }] : [], followUps: ['What should I wear today?'] };
    }
  }
  if (keep.length) {
    // "What jacket goes over my dress?" needs a jacket in every answer.
    const kind = /\b(?:what|which) (?:kind of |sort of )?([a-z]+) (?:go(?:es)?|works?|looks? good|should i|do i|can i|to wear)\b/.exec(first.rest)?.[1] ?? /^(?:a |an |some |the best |best )?([a-z]+) for (?:a |an |my |the )/.exec(first.rest)?.[1];
    const near = kind && !/^(colou?r|outfit|look|thing)s?$/.test(kind) ? WORDS.find(([re]) => re.test(kind)) : undefined;
    const partners = near ? pool.filter((i) => (near[2](i) || (/jacket|coat/.test(near[1]) && i.category === 'outerwear')) && !keep.some((k) => k.category === i.category)) : [];
    const each = partners.flatMap((p) => looksFor(pool, occasionIn(first.rest), seed, first, [...keep, p], [], scene).looks.slice(0, 1)).sort((x, y) => y.score - x.score).slice(0, 3);
    const looks = each.length ? each : looksFor(pool, occasionIn(first.rest), seed, first, keep, [], scene).looks;
    if (looks.length) {
      const ids = looks.map((o) => o.items.map((i) => i.id));
      return {
        ...base,
        content: `${each.length ? `Your ${each[0].items.find((i) => partners.includes(i))!.name.toLowerCase()}${each.length > 1 ? ' first' : ''}.` : `${looks.length === 1 ? 'One way' : `${['', '', 'Two', 'Three'][looks.length]} ways`} to wear your ${list(keep.map((i) => i.name.toLowerCase()))}.`} ${describe(looks[0], true)}`,
        outfits: ids.map((itemIds, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds })),
        actions: [{ type: 'wear', label: 'Wearing the first today', itemIds: ids[0] }],
        followUps: tweaks(first),
      };
    }
  }

  const occasion = occasionIn(scene.taste ? first.rest.replace(scene.taste.re, '') : first.rest) ?? scene.taste?.style;
  // Somewhere it has never heard of ("I'm going to a quilting bee"): still get them dressed, and say what it assumed.
  const strange = !occasion && !scene.season && /^(?:so |hey |ok )*(?:i'?m |we'?re |i am |we are )?(?:going|off|headed|heading|invited)(?: out)? (?:(?:to|for|on|see|watch|to see|to watch|to visit|visit) (?:the|a|an|my|our|some|his|her|their) |(?:to visit|to see|visit) (?=[a-z]))[a-z' -]{3,40}[.!?]*$/.test(q);
  const mood = scene.taste?.say ?? MOODS.find(([re]) => re.test(q))?.[1] ?? (strange ? 'I don’t know how dressed up that is, so this works most places. ' : undefined);
  const wearish = occasion || mood || scene.season || scene.rain || scene.wind || scene.color || (first.any && !first.other) || /wear|outfit|dress|look|today|tonight|\bsunny\b|\bnice (?:day|out|outside|weather)\b|tomorrow|style me|fit\b|put together|goe?s? with|pair with|\bsurprise me|\b(you|u) (choose|pick|decide)|(pick|choose|decide) for me|\bwhatever\b|\b(idk|i don.?t know|no idea|not sure)\b|\bdealer.?s choice|^(anything|something|go|start|random)[\s!.]*$/.test(q);
  // A remark about the plan ("it's outside"), not a question: keep the outfits and ask what to change.
  if (!wearish && history[history.length - 1]?.outfits?.length && !/\?|^(what|why|how|who|when|where|is|are|can|do|does|should|could|would)\b/.test(q) && q.trim().split(/\s+/).length > 1)
    return { ...base, content: 'Good to know. What should change? Say “warmer”, “dressier” or “no boots”, or keep it as it is.', followUps: ['Something warmer', 'Something dressier', 'Something else'] };
  // "Again", "next" or "in blue" with nothing before it: today's outfit is what they're after.
  if (!wearish && !history.some((t) => t.outfits?.length || t.picks?.length)) {
    const opener = /^(?:(?:show me |give me |one )?(?:more|again|next|another(?: one)?|keep going|go on|something else|a different one)|(?:something )?in ([a-z]+(?: [a-z]+)?))[\s!.?]*$/.exec(q);
    if (opener && (!opener[1] || colorsIn(opener[1]).length)) return answerTo(`what should i wear today${opener[1] ? `, something ${opener[1]}` : ''}`, ctx);
  }
  if (!wearish)
    return {
      ...base,
      content: 'That one’s beyond me. Tell me where you’re going, name a piece you want to wear, or ask how to get a stain out.',
      followUps: ['What should I wear today?', 'Plan my week'],
    };
  // Hours on your feet: no heels, no stiff soles.
  if (/\b(?:stand(?:ing)?|walk(?:ing)?|on (?:my|your) feet)\b.*\ball (?:day|night)\b|\ball day on my feet\b/.test(q) && !keep.length && pool.some((i) => i.shape === 'sneakers' || i.shape === 'flats')) pool = pool.filter((i) => i.category !== 'shoes' || i.shape === 'sneakers' || i.shape === 'flats');
  // Heels sink in sand and grass, and nobody skates in a skirt.
  if (!keep.length && /\bbeach\b|\b(?:garden|backyard|vineyard|barn|farm|outdoor|ranch) (?:wedding|party|ceremony)\b|\bpicnic\b|\bice skat/.test(q)) {
    const flat = pool.filter((i) => i.shape !== 'heels' && !(/\bice skat/.test(q) && ['skirt', 'dress', 'shorts', 'jumpsuit'].includes(i.shape)));
    if (flat.some((i) => i.category === 'shoes') && flat.some((i) => i.category === 'bottom' || i.shape === 'dress' || i.shape === 'jumpsuit')) pool = flat;
  }
  // The two days to leave the jeans at home.
  if (/new year|\bgala\b|\bopera\b|\bsymphony\b|\bballet\b(?! flats?)|first day (?:at|of) (?:a |my |the )?(?:new )?(?:work|job)|\bi'?m an? (?:\w+ )?(?:lawyer|attorney|banker|judge|paralegal)\b/.test(q) && !first.dress) first.dress = 1;
  // Clothes that may get dirty.
  if (/\bmoving\b|\bpaint(ing)?\b|\bgarden|\bcamping\b|\bchores?\b|\bwarehouse|\bconstruction\b|\bfactory\b|\bcleaning (the )?(house|garage)/.test(q) && !first.dress) first.dress = -1;
  // Tired of the usual? Then leave out the usual: what Hanger would say first, and what they wore lately.
  const usual = /\bbored (?:of|with)\b|\b(?:sick|tired) of\b|\bsame (?:thing|outfit|clothes)\b/.test(q);
  const often = usual ? [...looksFor(pool, occasion, 0, first, [], [], scene).looks.slice(0, 1).map((o) => o.items.map((i) => i.id)), ...(ctx.wearLog ?? []).slice(0, 5).map((e) => e.itemIds)] : [];
  const { looks, relaxed } = looksFor(pool, occasion, seed, usual ? { ...first, other: true } : first, [], often, scene);
  if (/hurry|\blate\b|minutes/.test(q) && !/minutes (?:in|outside|to|walk)|rain|snow/.test(q)) looks.sort((a, b) => a.items.length - b.items.length);
  const day = weekdayIn(q);
  const pick = looks[0]?.items.map((i) => i.id) ?? [];
  const note = /\bblack tie\b|\b(?:beach|garden|backyard|vineyard|barn|farm|outdoor|ranch) (?:wedding|party|ceremony)\b/.test(q)
    // Leggings and running shoes are made for it, whatever the hoodie says.
    || (occasion === 'sporty' && looks[0] && looks[0].items.filter((i) => ['bottom', 'shoes'].includes(i.category)).every((i) => i.styles.includes('sporty') || purposeOf(i) === 'gym' || /legging|jogger|track|sweat|running|sneaker/i.test(i.name))) ? '' : shortOf(occasion, relaxed);
  // "Wear my hoodie to dinner" when there is no hoodie: say so before suggesting something else.
  const my = /\bmy ([a-z' -]+?)(?= (?:to|with|for|at|on|in|and|today|tonight|tomorrow)\b|[?.!]|$)/.exec(first.rest)?.[1];
  const gone = my && !first.keep.length ? meant(my, ctx.wardrobe) : undefined;
  const absent = gone && !ctx.wardrobe.some(gone.hit) ? `You don’t own ${aOr(gone.word)} yet. ` : '';
  // "Easy to wear all day" is no praise at a wedding, and nothing should do the talking at a funeral.
  const tone = MOURNING.test(q) ? /casual|statement|touch of|^Complementary|^Crisp|street/ : occasion === 'formal' || relaxed ? /casual|street/ : undefined;
  // "Barbie" without anything pink isn't Barbie, and saying nothing would sound like it is.
  const pale = scene.taste?.word === 'Barbie' && !looks[0].items.some((i) => scene.taste!.fit(i) > 0) ? 'You don’t have anything pink for this weather, so this is the closest. ' : '';
  const bright = scene.taste?.word === 'goth' && looks[0].items.filter((i) => scene.taste!.fit(i) > 0).length < 2 ? 'You own hardly anything dark, so this only goes part of the way. ' : '';
  const opening = `${absent}${note}${mood ?? ''}${pale}${bright}${setting(scene, looks[0], first.warm > 0)}`;
  return {
    ...base,
    content: looks[0] ? `${opening || freshOf(LEAD, pickOf(looks[0].key))}${describe(looks[0], true, tone)}`.trim() : opening,
    outfits: looks.map((o, n) => ({ title: n === 0 ? 'My pick' : `Option ${n + 1}`, itemIds: o.items.map((i) => i.id) })),
    actions: pick.length
      ? [day ? { type: 'plan', label: `Plan the first for ${new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' })}`, day, itemIds: pick } : { type: 'wear', label: 'Wearing the first today', itemIds: pick }]
      : [{ type: 'go', label: 'Add clothes', to: 'closet' }],
    followUps: pick.length ? tweaks(first, occasion) : undefined,
  };
}
