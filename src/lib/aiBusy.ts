import { useSyncExternalStore } from 'react';

/** Whether the stylist is answering right now. The header orb watches this. */
let busy = false;
const subs = new Set<() => void>();

export function setAiBusy(next: boolean) {
  if (busy === next) return;
  busy = next;
  subs.forEach((f) => f());
}

export function useAiBusy() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => busy,
    () => false,
  );
}
