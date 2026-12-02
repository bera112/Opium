import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { StylistNotConfigured, type StylistItem } from './stylist';

/** "Ask the stylist": a short conversation about the person's own wardrobe. */

export interface ChatRequest {
  wardrobe: StylistItem[];
  catalog: StylistItem[];
  styleName?: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
}

const Answer = z.object({
  reply: z.string().describe('the answer, 1-4 short sentences, warm and specific, naming their pieces'),
  outfits: z
    .array(z.object({ title: z.string(), itemIds: z.array(z.string()) }))
    .describe('0-3 complete outfits from their wardrobe ids that answer the question'),
  picks: z.array(z.object({ itemId: z.string(), reason: z.string() })).describe('0-3 catalog ids worth buying, only if relevant'),
});
export type ChatAnswer = z.infer<typeof Answer>;

export const CHAT_RULES = `You are Hanger's personal stylist, chatting with someone about their own clothes.
Answer what they ask using the wardrobe below. When they ask what to wear, give complete outfits from their wardrobe ids: a top and bottom (or a dress) plus shoes, outerwear and one accessory optional, never two of a category. Suggest catalog pieces only when buying is relevant, by catalog id. If something can't be done with what they own, say so and suggest what would help. Keep replies short and concrete.`;

export async function runChat(req: ChatRequest, apiKey = process.env.ANTHROPIC_API_KEY): Promise<ChatAnswer> {
  if (!apiKey) throw new StylistNotConfigured('ANTHROPIC_API_KEY is not set on the server');
  const msgs = (req.messages ?? []).filter((m) => m.content?.trim()).slice(-12);
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') throw new Error('Send a question.');
  const client = new Anthropic({ apiKey });
  const context = JSON.stringify({ style: req.styleName, wardrobe: req.wardrobe, catalog: req.catalog });
  const res = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: zodOutputFormat(Answer) },
    // The wardrobe rarely changes between turns, so cache it.
    system: [{ type: 'text', text: `${CHAT_RULES}\n\nTheir data:\n${context}`, cache_control: { type: 'ephemeral' } }],
    messages: msgs,
  });
  if (res.stop_reason === 'refusal') throw new Error('The stylist can’t help with that one.');
  if (!res.parsed_output) throw new Error('The stylist didn’t finish. Try again.');
  return res.parsed_output;
}
