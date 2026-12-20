import { useEffect, useRef, useState, type Dispatch } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { IS_ARTIFACT } from './platform';
import type { Action, State } from './store';
import type { CloudStatus } from './cloud';

/**
 * Web and iOS builds: keeps the whole state in Supabase (`wardrobes`, one row per
 * person). People sign in anonymously, so there is no account to make; row-level
 * security limits every row to its owner. Off when the project isn't configured.
 */

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const REMOTE_ON = !IS_ARTIFACT && !!URL_ && !!KEY;

let client: Promise<SupabaseClient | null> | null = null;
function getClient(): Promise<SupabaseClient | null> {
  if (!REMOTE_ON) return Promise.resolve(null);
  client ??= import('@supabase/supabase-js')
    .then(({ createClient }) => createClient(URL_!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'hanger-auth' } }))
    .catch(() => null);
  return client;
}

async function userId(sb: SupabaseClient): Promise<string | null> {
  const { data } = await sb.auth.getSession();
  if (data.session?.user) return data.session.user.id;
  const { data: signed, error } = await sb.auth.signInAnonymously();
  return error ? null : (signed.user?.id ?? null);
}

/** What gets stored: everything, minus the long tail of web finds. */
function body(state: State) {
  return JSON.stringify({ ...state, finds: state.finds.slice(0, 40) });
}

function hasContent(s: State) {
  return s.wardrobe.length > 0 || s.wishlist.length > 0 || Object.keys(s.plans ?? {}).length > 0;
}

async function withTimeout<T>(p: PromiseLike<T>, ms = 12_000): Promise<T> {
  return Promise.race([Promise.resolve(p), new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

export function useRemoteSync(state: State, dispatch: Dispatch<Action>): CloudStatus {
  const [status, setStatus] = useState<CloudStatus>(REMOTE_ON ? 'loading' : 'off');
  const sbRef = useRef<SupabaseClient | null>(null);
  const uidRef = useRef<string | null>(null);
  const ready = useRef(false);
  const last = useRef('');
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    if (!REMOTE_ON) return;
    let live = true;
    (async () => {
      try {
        const sb = await getClient();
        const uid = sb ? await withTimeout(userId(sb)) : null;
        if (!sb || !uid) return live && setStatus('off');
        sbRef.current = sb;
        uidRef.current = uid;
        const { data, error } = await withTimeout(sb.from('wardrobes').select('state').eq('user_id', uid).maybeSingle());
        if (error) throw error;
        const saved = data?.state as State | undefined;
        if (saved && hasContent(saved)) {
          const cur = latest.current;
          const restored: State = {
            ...cur,
            ...saved,
            body: { ...cur.body, ...saved.body },
            findsSettings: { ...cur.findsSettings, ...saved.findsSettings },
          };
          last.current = body(restored);
          if (live) dispatch({ type: 'replace', state: restored });
        }
        ready.current = true;
        if (live) setStatus('synced');
      } catch {
        // Offline or not set up: keep working from this device's copy and never overwrite the cloud.
        if (live) setStatus('error');
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!REMOTE_ON || !ready.current || !sbRef.current) return;
    const t = window.setTimeout(() => {
      const json = body(state);
      if (json === last.current) return;
      const sb = sbRef.current!;
      const uid = uidRef.current!;
      setStatus('saving');
      queue.current = queue.current
        .then(async () => {
          const { error } = await withTimeout(sb.from('wardrobes').upsert({ user_id: uid, state: JSON.parse(json), updated_at: new Date().toISOString() }));
          if (error) throw error;
          last.current = json;
          setStatus('synced');
        })
        .catch(() => setStatus('error'));
    }, 1500);
    return () => window.clearTimeout(t);
  }, [state]);

  return status;
}
