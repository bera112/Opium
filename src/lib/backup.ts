import type { State } from './store';
import { EMPTY } from './store';
import { capability, IS_ARTIFACT } from './platform';
import { IS_NATIVE, shareFile } from './native';

/** Back up the whole wardrobe (photos included) to a JSON file, and restore it. */

interface BackupFile {
  app: 'hanger' | 'opium';
  version: 1;
  exportedAt: string;
  state: State;
}

type Downloads = { save(r: { filename: string; data: Blob | string }): Promise<unknown> };

export async function exportBackup(state: State): Promise<'saved' | 'cancelled'> {
  const file: BackupFile = { app: 'hanger', version: 1, exportedAt: new Date().toISOString(), state };
  const json = JSON.stringify(file);
  const name = `hanger-wardrobe-${file.exportedAt.slice(0, 10)}.json`;
  if (IS_ARTIFACT) {
    const dl = await capability<Downloads>('downloads');
    if (!dl) throw new Error('Saving files isn’t available here.');
    try {
      await dl.save({ filename: name, data: json });
      return 'saved';
    } catch {
      return 'cancelled';
    }
  }
  const blob = new Blob([json], { type: 'application/json' });
  if (IS_NATIVE) return (await shareFile(blob, name, 'Hanger wardrobe backup')) ? 'saved' : 'cancelled';
  const f = new File([blob], name, { type: 'application/json' });
  // iPhone (Safari and the app) saves files through the share sheet.
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f], title: 'Hanger wardrobe backup' });
      return 'saved';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'saved';
}

export async function readBackup(file: File): Promise<State> {
  let data: Partial<BackupFile>;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('That file isn’t a Hanger backup.');
  }
  return parseBackup(data);
}

/** Checks a saved wardrobe and fills in anything missing. */
export function parseBackup(data: { app?: string; state?: State }): State {
  const s = data?.state;
  if ((data?.app !== 'hanger' && data?.app !== 'opium') || !s || !Array.isArray(s.wardrobe)) throw new Error('That file isn’t a Hanger backup.');
  const ok = (i: unknown) => !!i && typeof i === 'object' && typeof (i as { id?: unknown }).id === 'string' && typeof (i as { shape?: unknown }).shape === 'string';
  return {
    ...EMPTY,
    ...s,
    wardrobe: s.wardrobe.filter(ok),
    wishlist: (s.wishlist ?? []).filter(ok),
    finds: (s.finds ?? []).filter(ok),
    outfits: Array.isArray(s.outfits) ? s.outfits : [],
    findsSettings: { ...EMPTY.findsSettings, ...s.findsSettings },
    body: { ...EMPTY.body, ...s.body },
  };
}
