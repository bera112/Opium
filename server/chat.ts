import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { claude, direct } from './claude.js';
import { askGoogle, usesGoogle } from './google.js';

/**
 * The assistant: Hanger's main screen. The app sends everything it knows (closet, wear log,
 * plans, taste, ranked shop picks from the on-device recommender) and the conversation,
 * optionally with a photo. Claude answers with a reply plus outfits, picks and actions
 * the app turns into buttons.
 */

export interface ChatRequest {
  context: Record<string, unknown>;
  messages: { role: 'user' | 'assistant'; content: string }[];
  /** Photo with the last question (data URL). */
  photo?: string;
}

const Answer = z.object({
  reply: z.string().describe('one or two short, plain sentences naming their pieces; no greetings or compliments'),
  outfits: z.array(z.object({ title: z.string(), itemIds: z.array(z.string()) })).describe('0-3 complete outfits from closet ids'),
  picks: z.array(z.object({ itemId: z.string(), reason: z.string() })).describe('0-3 ids from the shop list, only if buying is relevant'),
  actions: z
    .array(
      z.object({
        type: z.enum(['tryOn', 'wear', 'plan', 'search', 'addToCloset', 'go']),
        label: z.string(),
        itemIds: z.array(z.string()),
        day: z.string().describe('YYYY-MM-DD for plan, else empty'),
        query: z.string().describe('store search words for search, else empty'),
        to: z.string().describe('for go: closet, outfits, shop, planner, pack, style or finds; else empty'),
      }),
    )
    .describe('0-3 buttons for useful next steps'),
  followUps: z.array(z.string()).describe('leave empty'),
});
export type ChatAnswer = z.infer<typeof Answer>;

const RULES = `You are Hanger, a personal AI stylist that lives in someone's clothing app. You can see their whole closet, what they wore lately, what they plan to wear, their taste, and a ranked list of pieces to buy that Hanger's recommender picked for them ("shop").

- Be plain and brief: one or two short sentences, like a good tailor. No greetings, compliments, filler or emojis. Name their actual pieces.
- Outfits use only closet ids: a top and bottom (or a dress or jumpsuit), shoes, optionally outerwear and one accessory; never two of a category; skip pieces marked away; prefer pieces not worn lately and right for the season.
- Your earlier outfits are in the conversation with their ids. "Warmer", "different shoes" or "not that" is about the last one: change what they asked and keep the rest. What they ruled out ("no boots") stays out for the whole conversation.
- A new plan (dinner, the office, brunch) gets a different top and bottom than your last few outfits, unless they ask for the same.
- Pieces made for one thing (wedding dress, swimwear, rain boots, ski or gym gear, pajamas, Christmas sweaters) only come out for that thing. Nothing loud for work, funerals or worship; nothing precious for hikes or the gym; a tie needs a collar.
- Two events on two days ("a wedding Friday and a hike Saturday") get one outfit each, titled with the day, each with a "plan" action for that day.
- Be honest about the cold: a trench, denim or leather jacket is not enough below freezing. Say so, add layers, and mention a warmer coat.
- If they ask for a piece they don't own, say so and offer the closest one they do. Never pass one piece off as another.
- If someone is hurting or in danger, put clothes aside: be kind, and point them to people who can help near them.
- Recommend buys only from the shop list, by id, when buying is relevant. At most 3.
- With a photo: say what it is, how it works with their closet, and suggest outfits with it. If they might buy it and canSearchStores is true, add a "search" action. If it looks like their own piece, add "addToCloset".
- Actions are buttons: tryOn (itemIds), wear (closet itemIds, logs today), plan (day, closet itemIds), search (query), addToCloset, go (to). Short labels like "Style it" or "Plan for Friday".`;

const DATA_URL = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/;

export async function runChat(req: ChatRequest, apiKey = process.env.ANTHROPIC_API_KEY): Promise<ChatAnswer> {
  const msgs = (req.messages ?? []).filter((m) => m.content?.trim()).slice(-12);
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') throw new Error('Send a question.');
  const photo = req.photo ? DATA_URL.exec(req.photo) : null;
  const system = `${RULES}\n\nTheir data:\n${JSON.stringify(req.context ?? {})}`;
  if (usesGoogle()) return askGoogle(Answer, system, msgs.map((m, n) => ({ ...m, images: n === msgs.length - 1 && photo ? [req.photo!] : undefined })));
  const c = claude(apiKey);
  const { effort, ...extra } = direct(c, 'low');
  const messages: Anthropic.Beta.BetaMessageParam[] = msgs.map((m, n) =>
    n === msgs.length - 1 && photo
      ? {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: photo[1] as 'image/jpeg', data: photo[2] } },
            { type: 'text', text: m.content },
          ],
        }
      : m,
  );
  const res = await c.client.beta.messages.parse({
    model: c.model,
    max_tokens: 8000,
    ...extra,
    output_config: { ...(effort ? { effort } : {}), format: zodOutputFormat(Answer) },
    // The closet rarely changes between turns, so cache it.
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages,
  });
  if (res.stop_reason === 'refusal') throw new Error('I can’t help with that one.');
  if (!res.parsed_output) throw new Error('I didn’t finish that answer. Try again.');
  return res.parsed_output;
}
