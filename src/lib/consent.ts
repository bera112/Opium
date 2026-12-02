import { IS_ARTIFACT } from './platform';

/**
 * Asking before personal data goes to an AI service (App Store guideline 5.1.2(i)).
 * The artifact has its own consent prompt from claude.ai, so it is exempt here.
 */
let current: 'granted' | 'denied' | undefined;
let asker: (() => Promise<boolean>) | null = null;

export class ConsentDeclined extends Error {}

export function setConsentState(v: 'granted' | 'denied' | undefined) {
  current = v;
}

export function registerConsentAsker(fn: () => Promise<boolean>) {
  asker = fn;
}

export const hasAiConsent = () => IS_ARTIFACT || current === 'granted';

/** Resolves if AI may be used; asks the person the first time. */
export async function requireAiConsent(): Promise<void> {
  if (hasAiConsent()) return;
  if (!asker) throw new ConsentDeclined('AI features need your permission.');
  if (!(await asker())) throw new ConsentDeclined('AI features are turned off.');
}
