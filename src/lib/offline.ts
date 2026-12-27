import { Capacitor } from '@capacitor/core';
import { IS_ARTIFACT } from './platform';

/** Lets the website open without a signal. The iPhone app already has its files, and the artifact can't. */
export function keepForOffline() {
  if (IS_ARTIFACT || !import.meta.env.PROD || Capacitor.isNativePlatform() || !('serviceWorker' in navigator)) return;
  // After everything on screen has loaded, so it never slows down the first visit.
  const start = () => window.setTimeout(() => void navigator.serviceWorker.register('./sw.js').catch(() => {}), 3000);
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
