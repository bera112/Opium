import { useEffect, useRef, useState, type Dispatch } from 'react';
import { IS_ARTIFACT } from './platform';
import type { Action, State } from './store';
import type { CloudStatus } from './cloud';
import { incomplete } from './photobox';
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
  adopting = true;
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

const TOLD = 'hanger-backup-told';
/** True once: a closet of someone's own that lives only on this device. */
export function backupWorthMentioning(own: number): boolean {
  return REMOTE_ON && own >= 5 && !read(CODE) && !read(TOLD);
}
export const backupMentioned = () => write(TOLD, '1');

export function useBackupCode(): string | undefined {
  const [code, setCode] = useState(backupCode);
  useEffect(() => {
    const on = () => setCode(backupCode());
    window.addEventListener(CHANGED, on);
    return () => window.removeEventListener(CHANGED, on);
  }, []);
  return code;
}

/** Set right after opening someone's code: the online copy must win over whatever is here. */
let adopting = false;

export function useRemoteSync(state: State, dispatch: Dispatch<Action>): CloudStatus {
  const code = useBackupCode();
  const [status, setStatus] = useState<CloudStatus>(code ? 'loading' : 'off');
  /** The code whose copy has been read, so nothing is written over an unread backup. */
  const [ready, setReady] = useState<string>();
  /** Goes up to try again after a failure. */
  const [attempt, setAttempt] = useState(0);
  const fails = useRef(0);
  const last = useRef('');
  /** What this device had when it couldn't reach the backup, to notice edits made since. */
  const offline = useRef<string>();
  const sent = useRef(new Map<string, number>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(state);
  latest.current = state;

  const failed = () => {
    fails.current++;
    setStatus('error');
  };

  // After a failure, try again when the connection returns, or after 1, 2, 4… up to 30 minutes.
  useEffect(() => {
    if (!code || status !== 'error') return;
    const again = () => setAttempt((n) => n + 1);
    const t = window.setTimeout(again, Math.min(30, 2 ** (fails.current - 1)) * 60_000);
    window.addEventListener('online', again);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('online', again);
    };
  }, [status, code, attempt]);

  useEffect(() => {
    if (!code) {
      setReady(undefined);
      return setStatus('off');
    }
    if (ready === code) return;
    last.current = '';
    sent.current = new Map();
    let live = true;
    const before = strip(latest.current).json;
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
          if (!adopting && strip(latest.current).json !== before) {
            // Edited while the copy was loading: keep the edit and send it.
            write(UNSAVED, '1');
          } else {
            const restored = refill(latest.current, found.state, photos);
            photos.forEach((v, k) => sent.current.set(k, v.length));
            last.current = strip(restored).json;
            dispatch({ type: 'replace', state: restored });
          }
        }
        if (!live) return;
        adopting = false;
        offline.current = undefined;
        fails.current = 0;
        setReady(code);
        setStatus('synced');
      } catch {
        // Offline: keep working from this device's copy and never overwrite the backup.
        if (!live) return;
        offline.current ??= before;
        if (!adopting && strip(latest.current).json !== offline.current) write(UNSAVED, '1');
        failed();
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, dispatch, attempt]);

  useEffect(() => {
    if (!code || incomplete(state)) return;
    const { json, photos } = strip(state);
    if (ready !== code) {
      // An edit made while offline is kept and sent next time.
      if (!adopting && offline.current !== undefined && offline.current !== json) write(UNSAVED, '1');
      return;
    }
    if (json === last.current && [...photos].every(([k, v]) => sent.current.get(k) === v.length)) {
      write(UNSAVED);
      return;
    }
    write(UNSAVED, '1');
    const t = window.setTimeout(() => {
      setStatus('saving');
      queue.current = queue.current
        .then(async () => {
          if (backupCode() !== code) return;
          await rpc('backup_save', { code, new_state: JSON.parse(json), photo_ids: [...photos.keys()] });
          let missed = false;
          for (const [id, photo] of photos)
            if (sent.current.get(id) !== photo.length) {
              // One photo that won't go up doesn't hold back the rest.
              try {
                await rpc('backup_photo', { code, photo_id: id, photo });
                sent.current.set(id, photo.length);
              } catch {
                missed = true;
              }
            }
          if (missed) return failed();
          last.current = json;
          fails.current = 0;
          if (strip(latest.current).json === json) write(UNSAVED);
          setStatus('synced');
        })
        .catch(failed);
    }, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, code, ready, attempt]);

  return status;
}
