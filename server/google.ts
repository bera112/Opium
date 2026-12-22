import { z } from 'zod';

/**
 * The free way to run Hanger's AI: Google's Gemini API with a key from its free tier
 * (GEMINI_API_KEY). It answers questions and reads photos. Its free tier has no web search,
 * so store search still needs Claude. Google may use free-tier content to improve its
 * products, which the app says before anything is sent.
 */

const MODEL = process.env.GEMINI_MODEL || 'gemini-helium';
const URL_ = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';

/** An Anthropic key wins when both are set. */
export const usesGoogle = () => !process.env.ANTHROPIC_API_KEY && !!process.env.GEMINI_API_KEY;

export interface GoogleTurn {
  role: 'user' | 'assistant';
  content: string;
  /** Data URLs shown with the message. */
  images?: string[];
}

export async function askGoogle<T extends z.ZodType>(schema: T, system: string, turns: GoogleTurn[], fetcher: typeof fetch = fetch): Promise<z.infer<T>> {
  const { $schema: _, ...json } = z.toJSONSchema(schema) as Record<string, unknown>;
  const res = await fetcher(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GEMINI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      reasoning_effort: 'low',
      messages: [
        { role: 'system', content: system },
        ...turns.map((t) => ({
          role: t.role,
          content: t.images?.length ? [...t.images.map((url) => ({ type: 'image_url', image_url: { url } })), { type: 'text', text: t.content }] : t.content,
        })),
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: json } },
    }),
    signal: AbortSignal.timeout(50_000),
  });
  if (!res.ok) {
    console.error('Gemini', res.status, (await res.text()).slice(0, 500));
    // Out of today's free requests, or a bad key: the app answers on the device instead.
    throw Object.assign(new Error('The AI is resting for now.'), { status: res.status === 429 ? 402 : res.status });
  }
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = body.choices?.[0]?.message?.content;
  if (!text) throw new Error('I didn’t finish that answer. Try again.');
  return schema.parse(JSON.parse(text));
}
