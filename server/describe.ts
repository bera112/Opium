import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { claude, direct } from './claude.js';
import { askGoogle, usesGoogle } from './google.js';

/** Reads a clothing photo and fills in the item form: type, name, color, styles, seasons. */

export const SHAPES = ['tee', 'shirt', 'blouse', 'knit', 'cardigan', 'hoodie', 'jacket', 'blazer', 'coat', 'jeans', 'trousers', 'shorts', 'skirt', 'dress', 'jumpsuit', 'sneakers', 'boots', 'dressShoes', 'heels', 'flats', 'sandals', 'bag', 'cap', 'beanie', 'scarf', 'belt'] as const;

const Garment = z.object({
  isClothing: z.boolean().describe('false if the photo shows no clothing item'),
  shape: z.enum(SHAPES).describe('closest garment type'),
  name: z.string().describe('short shop-style name, e.g. "Navy wool overcoat"'),
  color: z.string().describe('main color as a hex code like #22304f'),
  styles: z.array(z.enum(['casual', 'smart', 'formal', 'sporty', 'street'])),
  seasons: z.array(z.enum(['spring', 'summer', 'fall', 'winter'])),
  brand: z.string().describe('brand only if a logo or label is clearly visible, else empty string'),
});
export type GarmentGuess = z.infer<typeof Garment>;

const ASK = 'Catalogue the main clothing item in this photo for a wardrobe app. Pick the garment type, a short name, its main color, which occasions it suits and which seasons it is worn in.';

const DATA_URL = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/;

export async function describeGarment(req: { image: string }, apiKey = process.env.ANTHROPIC_API_KEY): Promise<GarmentGuess> {
  const m = DATA_URL.exec(req.image ?? '');
  if (!m) throw new Error('Send the photo as a data URL.');
  if (usesGoogle()) return askGoogle(Garment, 'You catalogue clothes for a wardrobe app.', [{ role: 'user', content: ASK, images: [req.image] }]);
  const c = claude(apiKey);
  const { effort, ...extra } = direct(c, 'low');
  const res = await c.client.beta.messages.parse({
    model: c.model,
    max_tokens: 4000,
    ...extra,
    output_config: { ...(effort ? { effort } : {}), format: zodOutputFormat(Garment) },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: m[1] as 'image/jpeg', data: m[2] } },
          { type: 'text', text: ASK },
        ],
      },
    ],
  });
  if (res.stop_reason === 'refusal' || !res.parsed_output) throw new Error('Could not read that photo.');
  return res.parsed_output;
}
