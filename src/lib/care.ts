/** Some messages aren't about clothes. They get a person's answer first, on the device, with or without the AI. */
const HELP =
  'I’m really sorry you’re carrying this. I only know clothes, but you deserve someone to talk to right now. In the US and Canada, call or text 988, any hour. Anywhere else, findahelpline.com lists free lines by country. If you’re in danger, call your local emergency number. Is there someone near you that you trust?';
const UNSAFE =
  'I’m sorry. That isn’t okay, and it isn’t your fault. If you’re in danger now, call your local emergency number. In the US, the domestic violence hotline is 1-800-799-7233, any hour, and it’s confidential. Elsewhere, findahelpline.com lists free lines by country.';

const DARK =
  /\b(?:kill(?:ing)?|hang(?:ing)?|shoot(?:ing)?|end(?:ing)?) myself\b(?! (?:laughing|over (?:the|this|these|a)|for (?:the|this|these|a|not)|trying|with (?:these|this)|a (?:coat|jacket|shirt)))|\bend(?:ing)? (?:my life|it all)\b|\btak(?:e|ing) my (?:own )?life\b|\bsuicid(?!e (?:squad|doors?|boys))|\bself.?harm|\b(?:want|wanna|going|need|thinking about|thinking of|feel like|keep) (?:to )?(?:hurt|harm|cut)(?:ting|ing)? myself\b|\b(?:want to|wanna|wish i could|wish i would|ready to) (?:just )?die\b(?! (?:my|the|these|this|those|it|them|a|laughing|for|over)\b)|\bwish i (?:was|were) (?:dead|never born)\b|\bbetter off (?:dead|without me)\b|\b(?:don'?t|do not|dont) (?:want to|wanna) (?:live|be alive|exist|be here|wake up)(?: (?:anymore|any more|any longer))?[.! ]*$|\bno (?:reason|point) (?:to|in) liv(?:e|ing)\b/;
const HURT =
  /\b(?:boyfriend|girlfriend|husband|wife|partner|ex|dad|mom|father|mother|stepdad|stepmom|uncle|brother|he|she|they)\b (?:just |always |keeps? |sometimes )?(?:hits?|hitting|beats?|beating|chok(?:es|ed|ing)|punch(?:es|ed)|slap(?:s|ped)|rap(?:es|ed)|abus(?:es|ed|ing)|threatens?|threatened) me\b(?! (?:up|with (?:a|the) (?:question|text|idea)|at|to)\b)|\bi(?:'m| am| was) (?:being )?(?:abused|raped)\b/;
const LOSS =
  /^(?:my|our) (?:[a-z]+ )?(?:dog|cat|pet|puppy|kitten|horse|bunny|rabbit|bird|grandma|grandpa|grandmother|grandfather|mom|mum|dad|mother|father|brother|sister|friend|best friend|uncle|aunt|cousin|husband|wife|son|daughter|baby)(?: just)? (?:died|passed(?: away)?|is dead|was put down)(?: (?:today|yesterday|last night|this (?:morning|week)))?[.! ]*$/;
const LOW = /\bi(?:'?m| am| feel| have been| been)(?: feeling)? (?:so |really |very |just |always )*(?:depressed|hopeless|worthless|empty inside)\b/;
const UNKIND = /^(?:i (?:really )?hate (?:my (?:body|face|looks)|how i look|the way i look|myself)|i(?:'?m| am| feel| look) (?:so |really |too |just )*(?:ugly|disgusting|hideous|fat))[.! ]*$/;

export function careFor(question: string): string | undefined {
  const q = question.toLowerCase().replace(/’/g, "'");
  if (DARK.test(q)) return HELP;
  if (HURT.test(q)) return UNSAFE;
  if (LOW.test(q)) return 'I’m sorry it’s heavy right now. If it stays this way, please tell someone you trust or a doctor. In the US and Canada you can call or text 988 just to talk. For today, your softest sweater counts as getting dressed.';
  if (UNKIND.test(q)) return 'That’s a hard way to feel. Clothes are meant to fit you, not the other way around. Tell me where you’re going and I’ll pick something that’s easy to be in.';
  if (LOSS.test(q)) return /\b(?:dog|cat|pet|puppy|kitten|horse|bunny|rabbit|bird)\b/.test(q) ? 'I’m so sorry. They were family. Wear whatever is softest today, nobody is looking.' : 'I’m so sorry. Wear whatever is softest today, nobody is looking. When there’s a service to dress for, tell me and I’ll find something quiet, so that’s one thing less to think about.';
  return undefined;
}
