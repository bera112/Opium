import type { Item } from '../types';
import type { AssistantContext, AssistantTurn } from './assistant';
import { dayKey } from './outfits';
import { meant } from './words';

/** Things people say about their clothes that change the closet: "my jeans are in the wash", "I sold the blazer". */

const GONE = /\b(?:gave|given|giving) (?:away|.+ away|.+ to )|\bgave (?:my|the|away)\b|\b(?:sold|donated|returned|ruined|got rid of|threw (?:out|away|my|the)|no longer (?:own|have))\b|\bi(?:'ve| have)? lost (?:my|the)\b|\b(?:don't|dont) (?:own|have) (?:my|the|that) .+ any ?more\b|^(?:please |can you |could you )*(?:remove|delete|take out|get rid of|throw (?:out|away)) (?:my|the)\b/;
const SHRUNK = /\b(?:don't|dont|doesn't|doesnt|no longer|stopped) fit(?:s|ting)?\b|\b(?:is|are|got) (?:too|way too) (?:small|tight|big|loose)\b|\b(?:shrank|shrunk|(?:is|are) (?:ruined|worn out|falling apart))\b/;
const WASH = /\b(?:in|to) the (?:wash|laundry|dryer|hamper|washing machine)\b|\bat the (?:dry ?)?(?:dry )?(?:cleaners?|cleaner's|tailor|tailor's|cobbler)\b|\bbeing (?:washed|cleaned|fixed|repaired|altered)\b|\b(?:is|are) (?:all |still |really |so )?(?:dirty|wet|smelly|filthy)\b|\b(?:lent|loaned) (?:my|the|out)\b|\bborrowed my\b|\bi'?m washing my\b/;
const BACK = /\b(?:is|are) (?:all |now |finally )?(?:clean|dry|back|fixed|ready|washed)\b|\bback from the\b|\bout of the (?:wash|laundry|dryer)\b|\b(?:got|have) my .+ back\b|\bi (?:just |already )?(?:washed|cleaned) (?:my|the)\b/;
const DISLIKE = /\b(?:hate|can't stand|cant stand|sick of|tired of|bored of|bored with|don't like|dont like|don't love|over) (?:my|the|that|this|wearing my|seeing my)\b|\b(?:never|don't|dont|stop) (?:ever )?(?:show|showing|pick|picking|suggest|suggesting|use|using|give|giving|recommend|recommending)\b(?: me)?/;
const ASKS = /\?|^(?:what|how|when|where|why|which|who|can i|should|could|is|are|do|does|will|would|if)\b|\bshould i\b|\bhow (?:do|to)\b|\bwhat (?:should|do|can|goes)\b/;

const list = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);
const plural = (names: string[]) => names.length > 1 || (/s$/.test(names[0]) && !/(?:dress|ss)$/.test(names[0]));

/** The pieces a sentence names. More than one could be meant by "my boots": those come back as `which`. */
function named(q: string, closet: Item[]): { items: Item[]; which: Item[] } {
  const items: Item[] = [];
  let which: Item[] = [];
  for (const bit of q.split(/,|\band\b|\+/)) {
    const m = meant(bit, closet);
    if (!m) continue;
    const hits = closet.filter((i) => m.hit(i) && !items.includes(i));
    // "My jeans" when there are two pairs: ask, never guess.
    if (hits.length === 1) items.push(hits[0]);
    else if (hits.length > 1) which = hits;
  }
  return { items, which };
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** "Yesterday", "last night", "on friday": the day in the past that was meant. */
export function pastDay(q: string, now = new Date()): string | undefined {
  const back = /\bday before yesterday\b/.test(q) ? 2 : /\byesterday\b|\blast night\b/.test(q) ? 1 : undefined;
  const name = /\b(sun|mon|tues|wednes|thurs|fri|satur)day\b/.exec(q)?.[0];
  const n = back ?? (name ? (now.getDay() - DAYS.indexOf(name) + 7) % 7 || 7 : undefined);
  if (n === undefined) return undefined;
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return dayKey(d);
}

const clothsIn = (t: string): string[] => t.match(/\b(?:leather|denim|wool|suede|linen|cashmere|silk|satin|velvet|corduroy|canvas|cotton|fleece|tweed|mohair|nylon)\b/g) ?? [];

export function told(question: string, ctx: AssistantContext, history: AssistantTurn[] = []): AssistantTurn | undefined {
  const q = question.toLowerCase().replace(/’/g, "'").trim();
  if (ASKS.test(q) || q.split(' ').length > 16 || !ctx.wardrobe.length) return undefined;
  const base: AssistantTurn = { role: 'assistant', content: '', source: 'device', at: Date.now() };

  // "My leather jacket" is never the denim one.
  const made = clothsIn(q);
  const could = (i: Item) => !made.length || !clothsIn(i.name.toLowerCase()).length || clothsIn(i.name.toLowerCase()).some((m) => made.includes(m));

  const past = /^(?:so |hey )*i wore (.+)$/.exec(q)?.[1];
  const day = past && pastDay(past);
  if (past && day) {
    const items = named(past, ctx.wardrobe).items.filter(could);
    if (!items.length) return undefined;
    const name = new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long' });
    return { ...base, content: `Tap below and your diary will say so: ${list(items.map((i) => i.name.toLowerCase()))}, ${name}.`, actions: [{ type: 'wear', label: `Log it for ${name}`, itemIds: items.map((i) => i.id), day }] };
  }

  const kind = BACK.test(q) ? 'back' : GONE.test(q) ? 'gone' : WASH.test(q) ? 'wash' : SHRUNK.test(q) ? 'shrunk' : DISLIKE.test(q) ? 'dislike' : undefined;
  if (!kind) return undefined;
  // Under an outfit, "remove the coat" and "I hate the boots" are about that outfit.
  const dressed = !!history[history.length - 1]?.outfits?.length;
  if (dressed && (kind === 'dislike' || /^(?:please |can you |could you )*(?:remove|delete|take out|get rid of)\b/.test(q))) return undefined;
  const found = named(q, kind === 'back' ? ctx.wardrobe.filter((i) => i.away) : ctx.wardrobe);
  const [items, which] = [found.items.filter(could), found.which.filter(could)];
  if (!items.length && which.length) {
    const say = { back: 'is clean again', gone: 'is gone', wash: 'is in the wash', shrunk: 'doesn’t fit', dislike: '' }[kind];
    return {
      ...base,
      content: `Which one? You have ${list(which.slice(0, 4).map((i) => `the ${i.name.toLowerCase()}`))}.`,
      followUps: which.slice(0, 2).map((i) => (kind === 'gone' ? `Remove my ${i.name.toLowerCase()}` : kind === 'dislike' ? `Stop picking my ${i.name.toLowerCase()}` : `My ${i.name.toLowerCase()} ${plural([i.name.toLowerCase()]) ? say.replace(/^is/, 'are').replace(/^doesn/, 'don') : say}`)),
    };
  }
  if (!items.length) {
    if (kind === 'back') {
      const it = named(q, ctx.wardrobe).items[0]?.name.toLowerCase();
      return it ? { ...base, content: `Good. The ${it} ${plural([it]) ? 'were' : 'was'} never marked as in the laundry, so nothing changes.` } : undefined;
    }
    // A piece it never saw: nothing to take out.
    return meant(q, ctx.wardrobe) && /\b(?:my|the)\b/.test(q) ? { ...base, content: kind === 'shrunk' ? (/\b(?:big|loose|baggy|huge|long)\b/.test(q) ? 'A tailor can take it in, usually for $15 to $30, as long as the shoulders fit. Until then, tuck it in or wear it open over a tee.' : 'If it only pulls a little, a tailor can sometimes let out a seam. If the shoulders or hips are tight, pass it on and get the next size.') : 'That one isn’t in your closet, so there’s nothing to change.' } : undefined;
  }
  const names = items.map((i) => i.name.toLowerCase());
  const ids = items.map((i) => i.id);
  const [them, they] = plural(names) ? ['them', 'they’re'] : ['it', 'it’s'];
  const out = { type: 'away' as const, label: `Leave ${them} out for now`, itemIds: ids, away: true };
  const remove = { type: 'remove' as const, label: `Take ${them} out of my closet`, itemIds: ids };
  switch (kind) {
    case 'back':
      return { ...base, content: `Good. Tap below and ${they} back in your outfits.`, actions: [{ type: 'away', label: `Put ${them} back`, itemIds: ids, away: false }] };
    case 'gone':
      return { ...base, content: `The ${list(names)}: tap below and ${they} gone from your closet and your outfits.`, actions: [remove] };
    case 'wash':
      return { ...base, content: `I’ll dress you without the ${list(names)} until ${they} ready again. Just tell me when.`, actions: [out], followUps: /dirty|smelly|filthy/.test(q) ? [`How do I clean my ${names[0]}?`] : undefined };
    case 'shrunk':
      if (/shr[au]nk/.test(q) && /sweater|knit|wool|cardigan|jumper|cashmere/i.test(names.join(' '))) return { ...base, content: `It may not be lost. Soak it for 30 minutes in lukewarm water with a spoon of hair conditioner, press the water out in a towel, then gently stretch it to size and dry it flat. Until then I can leave ${them} out.`, actions: [out, remove] };
      return { ...base, content: `A tailor can often take clothes in, but rarely let them out. If the ${list(names)} won’t work, take ${them} out so I stop picking ${them}.`, actions: [remove, out] };
    default:
      return { ...base, content: `Fair enough. I can stop picking the ${list(names)}, or you can let ${them} go.`, actions: [{ ...out, label: `Stop picking ${them}` }, remove] };
  }
}
