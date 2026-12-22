import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { askGoogle, usesGoogle } from './google';

afterEach(() => vi.unstubAllEnvs());
const S = z.object({ reply: z.string() });
const answer = (status: number, body: unknown) => vi.fn(async (_u: unknown, _i?: RequestInit) => new Response(JSON.stringify(body), { status }));

it('sends photos and reads the structured answer', async () => {
  const f = answer(200, { choices: [{ message: { content: '{"reply":"Wear the boots."}' } }] });
  expect(await askGoogle(S, 'rules', [{ role: 'user', content: 'hi', images: ['data:image/jpeg;base64,AA'] }], f as typeof fetch)).toEqual({ reply: 'Wear the boots.' });
  const sent = JSON.parse(String(f.mock.calls[0][1]!.body));
  expect(sent.messages[1].content[0].image_url.url).toContain('data:image/jpeg');
  expect(sent.response_format.json_schema.schema.properties.reply.type).toBe('string');
});
it('falls back to the device when the free requests run out', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await expect(askGoogle(S, '', [{ role: 'user', content: 'hi' }], answer(429, {}) as typeof fetch)).rejects.toMatchObject({ status: 402 });
});
it('prefers an Anthropic key', () => {
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubEnv('GEMINI_API_KEY', 'x');
  expect(usesGoogle()).toBe(true);
  vi.stubEnv('ANTHROPIC_API_KEY', 'y');
  expect(usesGoogle()).toBe(false);
});
