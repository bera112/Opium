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
export function onRails<T extends Item>(list: T[], perRow: number, each: (one: T) => ReactNode, spare?: ReactNode) {
  const rows = rowsOf(list, perRow);
  // The empty hanger goes on the last rail, or on a new one when that's full.
  const last = spare ? rows.map((r) => !sits(r[0])).lastIndexOf(true) : -1;
  return rows.map((row, n) => {
    const shelf = sits(row[0]);
    return (
      <Fragment key={row[0].id}>
        <i className={`${shelf ? 'shelf' : 'rod'}${row.length === 1 ? ' lone' : ''}`} aria-hidden="true" />
        {row.map((i) => each(i as T))}
        {n === last && row.length === perRow && <i className="rod" aria-hidden="true" />}
        {n === last && spare}
      </Fragment>
    );
  });
}

/** An empty hanger, waiting for something to go on it. */
export const EmptyHanger = () => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M50 24v-4c0-3.500 6-4 6-10a6 6 0 0 0-12 0M50 24 11 47c-4.500 3-2.500 9 2.800 9h72.400c5.300 0 7.300-6 2.800-9Z" />
    <path className="plus" d="M50 73v18M41 82h18" />
  </svg>
);

/** One piece, on whichever it belongs. */
export const StoredArt = ({ item, className }: { item: Item; className?: string }) => <ItemArt item={item} className={className} stored={sits(item) ? 'shelf' : 'rail'} />;
