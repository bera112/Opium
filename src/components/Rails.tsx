import { Fragment, type ReactNode } from 'react';

/** Lays things out in rows, each row hanging from its own rail across the screen. */
export function onRails<T extends { id: string }>(list: T[], perRow: number, each: (one: T) => ReactNode) {
  return list.map((one, n) => (
    <Fragment key={one.id}>
      {n % perRow === 0 && <i className="rod" aria-hidden="true" />}
      {each(one)}
    </Fragment>
  ));
}
