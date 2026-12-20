import { useEffect, useRef, useState, type Dispatch } from 'react';
import type { Item } from '../types';
import { capability, IS_ARTIFACT } from './platform';
import type { Action, State } from './store';
import { useRemoteSync } from './remote';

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

const PHOTO_MAX = 240_000;
const isData = (s?: string) => !!s && s.startsWith('data:');
const photoKey = (id: string) => `photo-${id.replace(/[^A-Za-z0-9_\-.~:@+]/g, '_')}`.slice(0, 190);

function strip(state: State) {
  const photos = new Map<string, string>();
  const keep = (i: Item): Item => {
    if (!isData(i.image)) return i;
    if (i.image!.length <= PHOTO_MAX) photos.set(photoKey(i.id), i.image!);
    return { ...i, image: `photo:${photoKey(i.id)}` };
  };
  const body = {
    ...state,
    wardrobe: state.wardrobe.map(keep),
    wishlist: state.wishlist.map(keep),
    finds: state.finds.slice(0, 40),
    body: { ...state.body, photo: undefined as string | undefined },
  };
  if (isData(state.body.photo) && state.body.photo!.length <= PHOTO_MAX) {
    photos.set('photo-body', state.body.photo!);
    body.body.photo = 'photo:photo-body';
  }
  return { json: JSON.stringify(body), photos };
}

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
          const keys = new Set<string>();
          const scan = (v?: string) => v?.startsWith('photo:') && keys.add(v.slice(6));
          [...(saved.wardrobe ?? []), ...(saved.wishlist ?? [])].forEach((i) => scan(i.image));
          scan(saved.body?.photo);
          const photos = new Map<string, string>();
          await Promise.all(
            [...keys].map(async (k) => {
              const d = await c.doc(k).get().catch(() => null);
              const url = d?.exists ? String(d.data()?.data ?? '') : '';
              if (url) {
                photos.set(k, url);
                written.current.set(k, url.length);
              }
            }),
          );
          const fill = (i: Item): Item => (i.image?.startsWith('photo:') ? { ...i, image: photos.get(i.image.slice(6)) } : i);
          const restored: State = {
            ...state,
            ...saved,
            wardrobe: (saved.wardrobe ?? []).map(fill),
            wishlist: (saved.wishlist ?? []).map(fill),
            body: { ...state.body, ...saved.body, photo: saved.body?.photo?.startsWith('photo:') ? photos.get(saved.body.photo.slice(6)) : saved.body?.photo },
            findsSettings: { ...state.findsSettings, ...saved.findsSettings },
          };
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
    if (!IS_ARTIFACT || !ready.current || !coll.current) return;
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
