import { useEffect, useRef, useState, type Dispatch } from 'react';
import { IS_ARTIFACT } from './platform';
import type { Action, State } from './store';
import type { CloudStatus } from './cloud';
import { photoKeys, refill, strip } from './split';

/**
 * Web and iOS builds: an optional online backup with no account. Turning it on makes a random
 * code; whoever has the code has the closet, so the server only keeps a hash of it. The same
 * code opens the closet on another phone.
 */

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const REMOTE_ON = !IS_ARTIFACT && !!URL_ && !!KEY;

const CODE = 'hanger-backup-code';
const UNSAVED = 'hanger-backup-unsaved';
const CHANGED = 'hanger-backup-changed';
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const read = (k: string) => {
  try {
    return localStorage.getItem(k) ?? undefined;
  } catch {
    return undefined;
  }
};
const write = (k: string, v?: string) => {
  try {
    if (v === undefined) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private browsing */
  }
};

/** 100 random bits, in letters that are hard to mix up. */
export function newCode(): string {
  return [...crypto.getRandomValues(new Uint8Array(20))].map((b) => ALPHABET[b & 31]).join('');
}
/** Accepts a code typed with spaces, dashes, lower case, or O/I/L for 0/1. */
export function cleanCode(text: string): string | undefined {
  const c = text.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(c) ? c : undefined;
}
export const showCode = (c: string) => c.replace(/(.{5})(?=.)/g, '$1-');

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`backup ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
type Loaded = { state: State; photo_ids: string[] } | null;

export const backupCode = () => (REMOTE_ON ? read(CODE) : undefined);
const announce = () => window.dispatchEvent(new Event(CHANGED));

export function startBackup() {
  write(CODE, newCode());
  write(UNSAVED, '1');
  announce();
}
/** Opens the closet behind a code on this device. False when there is no such backup. */
export async function openBackup(code: string): Promise<boolean> {
  if (!(await rpc<Loaded>('backup_load', { code }))) return false;
  write(UNSAVED);
  write(CODE, code);
  announce();
  return true;
}
/** Turns the backup off and deletes the online copy. */
export async function deleteBackup() {
  const code = backupCode();
  if (!code) return;
  await rpc('backup_delete', { code });
  write(CODE);
  write(UNSAVED);
  announce();
}

export function useBackupCode(): string | undefined {
  const [code, setCode] = useState(backupCode);
  useEffect(() => {
    const on = () => setCode(backupCode());
    window.addEventListener(CHANGED, on);
    return () => window.removeEventListener(CHANGED, on);
  }, []);
  return code;
}

export function useRemoteSync(state: State, dispatch: Dispatch<Action>): CloudStatus {
  const code = useBackupCode();
  const [status, setStatus] = useState<CloudStatus>(code ? 'loading' : 'off');
  /** The code whose copy has been read, so nothing is written over an unread backup. */
  const [ready, setReady] = useState<string>();
  const last = useRef('');
  const offline = useRef('');
  const sent = useRef(new Map<string, number>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    last.current = '';
    sent.current = new Map();
    setReady(undefined);
    if (!code) return setStatus('off');
    let live = true;
    setStatus('loading');
    (async () => {
      try {
        // Changes made here that never reached the backup win over the older copy.
        const found = read(UNSAVED) ? null : await rpc<Loaded>('backup_load', { code });
        if (found) {
          const photos = new Map<string, string>();
          const have = new Set(found.photo_ids);
          const want = photoKeys(found.state).filter((k) => have.has(k));
          for (let i = 0; i < want.length; i += 6)
            await Promise.all(
              want.slice(i, i + 6).map(async (id) => {
                const data = await rpc<string | null>('backup_photo_load', { code, photo_id: id });
                if (data) photos.set(id, data);
              }),
            );
          if (!live) return;
          const restored = refill(latest.current, found.state, photos);
          photos.forEach((v, k) => sent.current.set(k, v.length));
          last.current = strip(restored).json;
          dispatch({ type: 'replace', state: restored });
        }
        if (!live) return;
        setReady(code);
        setStatus('synced');
      } catch {
        // Offline: keep working from this device's copy and never overwrite the backup.
        if (live) setStatus('error');
      }
    })();
    return () => {
      live = false;
    };
  }, [code, dispatch]);

  useEffect(() => {
    if (!code) return;
    const { json, photos } = strip(state);
    if (ready !== code) {
      // Still opening, or offline. An edit made offline is kept and sent next time.
      if (status === 'error') {
        if (!offline.current) offline.current = json;
        else if (offline.current !== json) write(UNSAVED, '1');
      }
      return;
    }
    if (json === last.current && [...photos].every(([k, v]) => sent.current.get(k) === v.length)) return;
    write(UNSAVED, '1');
    const t = window.setTimeout(() => {
      setStatus('saving');
      queue.current = queue.current
        .then(async () => {
          if (backupCode() !== code) return;
          await rpc('backup_save', { code, new_state: JSON.parse(json), photo_ids: [...photos.keys()] });
          for (const [id, photo] of photos)
            if (sent.current.get(id) !== photo.length) {
              await rpc('backup_photo', { code, photo_id: id, photo });
              sent.current.set(id, photo.length);
            }
          last.current = json;
          if (strip(latest.current).json === json) write(UNSAVED);
          setStatus('synced');
        })
        .catch(() => setStatus('error'));
    }, 1500);
    return () => window.clearTimeout(t);
  }, [state, code, ready, status]);

  return status;
}
