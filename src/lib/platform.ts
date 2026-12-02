/**
 * Where the app runs. The same code ships as the web app, the iOS app and a
 * claude.ai artifact (built with `npm run build:artifact`). Inside an artifact the
 * page is sandboxed: no outside network, no confirm(), no downloads or sharing,
 * but it can ask Claude (`sample`), keep data per person (`db`) and save files
 * (`downloads`) through the artifact runtime.
 */
export const IS_ARTIFACT = import.meta.env.VITE_TARGET === 'artifact';

type Runtime = { use: (name: string) => Promise<unknown> };

const cache = new Map<string, Promise<unknown>>();

/** An artifact capability, or null when unavailable (always null outside an artifact). */
export function capability<T>(name: string): Promise<T | null> {
  if (!IS_ARTIFACT) return Promise.resolve(null);
  let p = cache.get(name);
  if (!p) {
    const rt = (window as unknown as { claude?: Runtime }).claude;
    p = rt?.use ? rt.use(name).catch(() => null) : Promise.resolve(null);
    cache.set(name, p);
  }
  return p as Promise<T | null>;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
