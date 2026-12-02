import { Capacitor } from '@capacitor/core';

/**
 * Small native touches for the iPhone/iPad app. Every function is a no-op on the web
 * and in the artifact, and plugins load lazily so the web bundle stays small.
 */
export const IS_NATIVE = Capacitor.isNativePlatform();

/** A light tap of the Taptic Engine for confirmations (saved, logged, added). */
export async function tap(kind: 'light' | 'success' = 'light') {
  if (!IS_NATIVE) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
    else await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* haptics unavailable */
  }
}

/** Status bar text follows the app's light or dark theme. */
export async function syncStatusBar(dark: boolean) {
  if (!IS_NATIVE) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
  } catch {
    /* ignore */
  }
}

/**
 * Follow the iPhone's Larger Text setting (Settings → Accessibility → Display & Text Size).
 * The web view ignores it by default; TextZoom reads the preferred size and applies it.
 */
export async function followTextSize() {
  if (!IS_NATIVE) return;
  try {
    const { TextZoom } = await import('@capacitor/text-zoom');
    const apply = async () => {
      const { value } = await TextZoom.getPreferred();
      // Cap the zoom so layouts stay usable at the very largest sizes.
      await TextZoom.set({ value: Math.min(value, 1.6) });
    };
    await apply();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void apply());
  } catch {
    /* ignore */
  }
}

export async function hideSplash() {
  if (!IS_NATIVE) return;
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide({ fadeOutDuration: 250 });
  } catch {
    /* ignore */
  }
}

/** Open outside links in an in-app Safari sheet instead of leaving the app. */
export function interceptExternalLinks() {
  if (!IS_NATIVE) return;
  document.addEventListener(
    'click',
    async (e) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || !/^https?:\/\//.test(a.href) || a.href.startsWith(location.origin)) return;
      e.preventDefault();
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url: a.href, presentationStyle: 'popover' });
    },
    true,
  );
}

/** Share or save a file through the iOS share sheet. Returns false if cancelled. */
export async function shareFile(data: Blob, filename: string, title: string): Promise<boolean> {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const base64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = reject;
    r.readAsDataURL(data);
  });
  const written = await Filesystem.writeFile({ path: filename, data: base64, directory: Directory.Cache });
  try {
    await Share.share({ title, files: [written.uri] });
    return true;
  } catch {
    return false; // the person closed the sheet
  }
}
