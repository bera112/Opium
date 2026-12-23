import { Fragment, type ReactNode } from 'react';
import type { Item } from '../types';
import { sits } from '../lib/board';
import { ItemArt } from './GarmentArt';

/**
 * Rows for a wardrobe. Things that hang share a row and things that sit share a row, so
 * the next one of the same kind moves up to fill it. Half-empty rows go last.
 */
export function rowsOf(list: Item[], perRow: number): Item[][] {
  const waiting: [Item[], Item[]] = [[], []];
  const rows: Item[][] = [];
  for (const i of list) {
    const row = waiting[sits(i) ? 1 : 0];
    row.push(i);
    if (row.length === perRow) rows.push(row.splice(0));
  }
  return [...rows, ...waiting.filter((r) => r.length)];
}

/** Lays pieces out in rows, each on a rail or a shelf that runs across the screen. */
export function onRails<T extends Item>(list: T[], perRow: number, each: (one: T) => ReactNode) {
  return rowsOf(list, perRow).map((row) => {
    const shelf = sits(row[0]);
    return (
      <Fragment key={row[0].id}>
        <i className={shelf ? 'shelf' : 'rod'} aria-hidden="true" />
        {row.map((i) => each(i as T))}
      </Fragment>
    );
  });
}

/** One piece, on whichever it belongs. */
export const StoredArt = ({ item, className }: { item: Item; className?: string }) => <ItemArt item={item} className={className} stored={sits(item) ? 'shelf' : 'rail'} />;
