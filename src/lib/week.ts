/** Where the calendar week starts on Sunday, for browsers that can't say themselves. */
const SUNDAY = new Set(['US', 'CA', 'MX', 'BR', 'JP', 'KR', 'TW', 'HK', 'IL', 'IN', 'PH', 'ZA', 'CO', 'PE', 'VE', 'TH', 'SG', 'ID', 'SA']);

/** 0 for Sunday, 1 for Monday, 6 for Saturday: the first day of the week where this phone is set to. */
export function firstDayOfWeek(language = typeof navigator === 'undefined' ? 'en-US' : navigator.language): number {
  try {
    const at = new Intl.Locale(language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    const day = at.getWeekInfo?.().firstDay ?? at.weekInfo?.firstDay;
    if (day) return day % 7;
    return SUNDAY.has(at.maximize().region ?? '') ? 0 : 1;
  } catch {
    return 1;
  }
}
