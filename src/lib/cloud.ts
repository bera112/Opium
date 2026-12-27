import { useEffect, useRef, useState, type Dispatch } from 'react';
import { capability, IS_ARTIFACT } from './platform';
import type { Action, State } from './store';
import { useRemoteSync } from './remote';
import { incomplete } from './photobox';
import { photoKeys, refill, strip } from './split';

/**
 * Artifact-only: keeps the whole state in the viewer's private store
 * (data/users/<id>/…), so a wardrobe survives across visits and devices.
 * Layout: one `state` document (everything except photos) plus one
 * `photo-<itemId>` document per uploaded photo, since a document holds at most 256 KiB.
 */

type DocSnap = { exists: boolean; data(): Record<string, unknown> | undefined };
type DocRef = { get(): Promise<DocSnap>; set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
type DB = { collection(path: string): { doc(id: string): DocRef } };
type User = { id(): Promise<string | null> };

export type CloudStatus = 'off' | 'loading' | 'synced' | 'saving' | 'error';

async function withTimeout<T>(p: Promise<T>, ms = 10_000): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

export function useCloudSync(state: State, dispatch: Dispatch<Action>): CloudStatus {
  const remote = useRemoteSync(state, dispatch);
  const artifact = useArtifactSync(state, dispatch);
  return IS_ARTIFACT ? artifact : remote;
}

function useArtifactSync(state: State, dispatch: Dispatch<Action>): CloudStatus {
  const [status, setStatus] = useState<CloudStatus>(IS_ARTIFACT ? 'loading' : 'off');
  const coll = useRef<{ doc(id: string): DocRef } | null>(null);
  const ready = useRef(false);
  const lastJson = useRef('');
  const written = useRef(new Map<string, number>()); // photo key -> length written
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  // Load once.
  useEffect(() => {
    if (!IS_ARTIFACT) return;
    let live = true;
    (async () => {
      const [db, user] = await Promise.all([capability<DB>('db'), capability<User>('user')]);
      const uid = await user?.id().catch(() => null);
      if (!db || !uid) return live && setStatus('off');
      const c = db.collection(`data/users/${uid}`);
      coll.current = c;
      try {
        const snap = await withTimeout(c.doc('state').get());
        if (snap.exists) {
          const saved = JSON.parse(String(snap.data()?.json ?? '{}')) as State;
          const photos = new Map<string, string>();
          await Promise.all(
            photoKeys(saved).map(async (k) => {
              const d = await c.doc(k).get().catch(() => null);
              const url = d?.exists ? String(d.data()?.data ?? '') : '';
              if (url) {
                photos.set(k, url);
                written.current.set(k, url.length);
              }
            }),
          );
          const restored = refill(state, saved, photos);
          lastJson.current = strip(restored).json;
          if (live) dispatch({ type: 'replace', state: restored });
        }
        ready.current = true;
        if (live) setStatus('synced');
      } catch {
        // Can't reach the store: keep working from this browser's copy, don't overwrite anything.
        if (live) setStatus('error');
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save on change, debounced, one write at a time.
  useEffect(() => {
    if (!IS_ARTIFACT || !ready.current || !coll.current || incomplete(state)) return;
    const t = window.setTimeout(() => {
      const { json, photos } = strip(state);
      const c = coll.current!;
      const jobs: (() => Promise<unknown>)[] = [];
      for (const [k, url] of photos) if (written.current.get(k) !== url.length) jobs.push(() => c.doc(k).set({ data: url }).then(() => written.current.set(k, url.length)));
      if (json !== lastJson.current) jobs.push(() => c.doc('state').set({ json, v: 1, savedAt: Date.now() }).then(() => (lastJson.current = json)));
      for (const k of [...written.current.keys()]) if (!photos.has(k)) jobs.push(() => c.doc(k).delete().then(() => written.current.delete(k)));
      if (!jobs.length) return;
      setStatus('saving');
      queue.current = queue.current
        .then(async () => {
          for (const job of jobs) await job();
          setStatus('synced');
        })
        .catch(() => setStatus('error'));
    }, 1500);
    return () => window.clearTimeout(t);
  }, [state]);

  return status;
}
