/** Questions about Hanger itself. Everything here has to stay true: change it when the app changes. */
const HELP: [RegExp, string, 'closet' | 'shop' | 'pack' | undefined][] = [
  [/\bhow (do|can|should) (i|you) (add|upload|put|import|enter|scan)\b(?!.*\b(outfit|color|colour|layer|accessor))|\bhow to add\b|\bwhere do i add\b/, 'Tap the + at the bottom. “Photos of your clothes” takes several at once and cuts out the background for you. No photo? Pick “Without a photo”, type its name, and Hanger draws it.', 'closet'],
  [/\bhow (does|do) (this|it|the app|hanger|you) work\b|\bhow (do|to) i? ?use (this|it|the app|hanger)\b|\bwhat (is|does) (this app|hanger)\b/, 'Add your clothes with the +, then ask me what to wear. Closet holds your pieces, Outfits is for mixing, saving, planning the week and packing, and Shop shows what would go with what you own.', undefined],
  [/\b(is|are) (my|the) (data|info|information|photos?|pictures|clothes|closet|wardrobe) (private|safe|secure|public|shared)\b|\b(privacy|who can see|can (anyone|anybody|people|others|someone|my \w+) see)\b|\bdo you (sell|share|keep|store|save|use|collect|steal|track) (?:my|me)\b|\bwhere (is|are) my (data|photos?|clothes) (saved|stored|kept)\b/, 'Only you can see it. There are no ads and no tracking, and nothing goes to an AI without your OK. Settings shows where your closet is saved, and you can delete all of it there.', undefined],
  [/\b(new|switch|change|another|other|lost my|second) (phone|device|computer)\b|\bback ?up\b|\btransfer my (closet|clothes|wardrobe)\b/, 'Open Settings, the gear at the top right, and look under Your data. “Save a copy” gives you a file with your whole closet, and “Open a copy” brings it back on another phone.', undefined],
  [/\bhow (do|can) i (share|send)\b|\bshare (my|this|an) (outfit|look)\b/, 'Open an outfit and tap the share button next to the heart. It makes a picture of the look you can send to anyone.', undefined],
  [/\bhow (do|can) i (delete|remove|edit|rename|change|fix) (?!my (size|style|look|password|account|hair))(a |an |my |the |this |something )?(piece|item|name|colou?r of|photo|clothes|shirt|price)/, 'Open the piece in your closet and tap the three dots. “Edit details” changes its name, color, type or photo, and “Remove from closet” takes it out. You can undo that right after.', 'closet'],
  [/\b(change|switch|set) (the |my )?currency\b|\bin (euros|pounds|lira|yen)\b\?*$/, 'That’s in Settings, the gear at the top right, under Money.', undefined],
  [/\b(delete|erase|reset|clear) (everything|all my data|my data|my account|the app|my (whole |entire )?(closet|wardrobe))\b/, 'Open Settings, the gear at the top right, and tap “Delete all my data” under Your data. Save a copy first if you might want it back.', undefined],
  [/\b(what|which) (stores?|shops?|brands?) (do|does|are|is)\b|\bwhere (is|are) (the|these|those) (clothes|pieces|items) from\b/, 'Shop shows pieces from many different stores, each picked for how well it goes with your closet. Found something elsewhere? Tap +, then “Something from a store”, and I’ll count the outfits it would make before you buy it.', 'shop'],
  [/\bhow (do|can|to) (i )?(change|set|enter|add|update) (my |a )?(size|sizes|measurements)\b/, 'Hanger doesn’t keep sizes. It matches colors and styles, so check the store’s size chart before you buy.', undefined],
  [/\b(forgot|reset|change) my password\b|\bhow (do|can) i (log ?in|sign ?(in|up)|log ?out|sign ?out)\b|\bcreate an account\b/, 'Hanger has no accounts, so there’s no password to remember. Just open it.', undefined],
];

export function appHelp(q: string): { say: string; to?: 'closet' | 'shop' | 'pack' } | undefined {
  const found = HELP.find(([re]) => re.test(q));
  return found && { say: found[1], to: found[2] };
}
